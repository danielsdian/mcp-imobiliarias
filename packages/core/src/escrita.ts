// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Peças comuns da escrita controlada (ERP, Google Contatos e futuros conectores): prévia
 * assinada, validade e registro de auditoria. Este módulo não faz nenhuma chamada HTTP: quem
 * grava são os módulos `escrita/` de cada conector, com rotas fixas.
 *
 * O idPrevia é "<expiraEm>.<HMAC-SHA256>". O HMAC cobre a ação (nome da ferramenta), o
 * identificador do alvo (id do contato, rota fixa etc.), a expiração e o hash do conteúdo
 * canônico, com um segredo que o modelo não conhece. A assinatura é conferida com
 * `crypto.timingSafeEqual`. Cada id vale uma vez por processo.
 */

import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { appendFileSync } from "node:fs";
import { ApiError } from "./http.js";
import { maskDocumentsInText, maskSensitive } from "./mask.js";

/** Validade padrão da prévia: 10 minutos (o Google Contatos usa 15, definido no conector). */
export const VALIDADE_PREVIA_PADRAO_MS = 10 * 60_000;

/**
 * JSON com as chaves ordenadas, para o mesmo conteúdo sempre gerar o mesmo hash. Como no
 * JSON.stringify, propriedades `undefined` são omitidas: chave ausente e chave `undefined` dão o
 * mesmo hash na prévia e na confirmação.
 */
export function jsonCanonico(valor: unknown): string {
  if (Array.isArray(valor)) return `[${valor.map(jsonCanonico).join(",")}]`;
  if (valor !== null && typeof valor === "object") {
    const obj = valor as Record<string, unknown>;
    const chaves = Object.keys(obj)
      .filter((k) => obj[k] !== undefined)
      .sort((a, b) => a.localeCompare(b, "en"));
    return `{${chaves.map((k) => `${JSON.stringify(k)}:${jsonCanonico(obj[k])}`).join(",")}}`;
  }
  return JSON.stringify(valor);
}

export function hashConteudo(conteudo: unknown): string {
  return createHash("sha256").update(jsonCanonico(conteudo)).digest("hex");
}

export class ErroPrevia extends ApiError {
  constructor(message: string) {
    super(message);
    this.name = "ErroPrevia";
  }
}

export class Previas {
  private readonly usadas = new Map<string, number>();

  constructor(
    private readonly segredo: Buffer = randomBytes(32),
    private readonly validadeMs: number = VALIDADE_PREVIA_PADRAO_MS,
    private readonly agora: () => number = Date.now,
  ) {}

  private assinar(acao: string, identificador: string, expira: number, hash: string): string {
    return createHmac("sha256", this.segredo)
      .update(JSON.stringify([acao, identificador, expira, hash]))
      .digest("base64url");
  }

  emitir(acao: string, conteudo: unknown, identificador = ""): { idPrevia: string; expiraEm: string } {
    const expira = this.agora() + this.validadeMs;
    return {
      idPrevia: `${expira}.${this.assinar(acao, identificador, expira, hashConteudo(conteudo))}`,
      expiraEm: new Date(expira).toISOString(),
    };
  }

  /** Confere o id e o marca como usado. Lança ErroPrevia com a razão quando não vale. */
  consumir(acao: string, conteudo: unknown, idPrevia: string | undefined, identificador = ""): void {
    const m = /^(\d{10,16})\.([A-Za-z0-9_-]{43})$/.exec(idPrevia ?? "");
    if (!m) throw new ErroPrevia("idPrevia ausente ou inválido. Gere uma nova prévia (chame sem confirmar).");
    const expira = Number(m[1]);
    const esperado = Buffer.from(this.assinar(acao, identificador, expira, hashConteudo(conteudo)));
    const recebido = Buffer.from(m[2]);
    if (esperado.length !== recebido.length || !timingSafeEqual(esperado, recebido)) {
      throw new ErroPrevia(
        "A confirmação não corresponde à prévia: os argumentos mudaram ou o registro foi alterado na origem desde a " +
          "prévia. Gere uma nova prévia e mostre ao usuário.",
      );
    }
    const agora = this.agora();
    if (agora > expira) throw new ErroPrevia("A prévia expirou. Gere uma nova prévia e peça a confirmação de novo.");
    if (this.usadas.has(idPrevia!))
      throw new ErroPrevia("Esta prévia já foi usada. Para gravar de novo, gere outra prévia.");
    for (const [id, exp] of this.usadas) if (exp < agora) this.usadas.delete(id);
    this.usadas.set(idPrevia!, expira);
  }
}

export type EventoAuditoria = "previa" | "tentativa" | "sucesso" | "falha" | "recusada";

/** Campos mínimos de todo registro; cada conector acrescenta os seus (rota, contato, hashes...). */
export interface RegistroBase {
  evento: EventoAuditoria;
  ferramenta: string;
  metodo: string;
  rota: string;
  /** Últimos caracteres do idPrevia, para ligar prévia, tentativa e resultado. */
  previa?: string;
  statusHttp?: number;
  motivo?: string;
}

export type Escritor = (linha: string) => void;

/**
 * Registro de auditoria: uma linha JSON por evento, sempre em stderr ("[auditoria]") e, se houver
 * arquivo, também acrescentada a ele (JSON Lines, permissão 600). Antes de gravar, `campos` e
 * `motivo` passam pela máscara LGPD, como defesa extra: o chamador já deve mandar só IDs, nomes de
 * campos e hashes. Se o arquivo falhar, o erro sobe e quem chama decide se a escrita segue.
 */
export class AuditoriaEscrita<R extends RegistroBase = RegistroBase> {
  constructor(
    private readonly conector: string,
    private readonly operador?: string,
    private readonly arquivo?: string,
    private readonly stderr: Escritor = (l) => process.stderr.write(`[auditoria] ${l}\n`),
    private readonly anexar: (arquivo: string, linha: string) => void = (a, l) =>
      appendFileSync(a, `${l}\n`, { encoding: "utf8", mode: 0o600 }),
    private readonly agora: () => Date = () => new Date(),
  ) {}

  registrar(r: R): void {
    const redigido = { ...r } as Record<string, unknown>;
    if ("campos" in redigido) redigido.campos = maskSensitive(redigido.campos);
    if (typeof redigido.motivo === "string") redigido.motivo = maskDocumentsInText(redigido.motivo);
    // Campos fixos por último: o registro do chamador não os sobrescreve.
    const fixos = {
      ts: this.agora().toISOString(),
      conector: this.conector,
      ...(this.operador ? { operador: this.operador } : {}),
    };
    const linha = JSON.stringify({ ...fixos, ...redigido, ...fixos });
    this.stderr(linha);
    if (this.arquivo) this.anexar(this.arquivo, linha);
  }
}
