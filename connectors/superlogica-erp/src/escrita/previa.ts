// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Prévia assinada: toda escrita acontece em duas chamadas. A primeira devolve o que seria
 * enviado e um idPrevia; a segunda só grava com confirmar=true, o mesmo idPrevia e argumentos
 * que gerem exatamente o mesmo corpo.
 *
 * O idPrevia é "<expiraEm>.<HMAC-SHA256(ferramenta, expiraEm, hash do corpo)>". Não depende de
 * estado (funciona com várias instâncias se SUPERLOGICA_ESCRITA_SEGREDO for o mesmo), expira e
 * não pode ser forjado pelo modelo. Cada id só vale uma vez por processo.
 */

import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/** JSON com as chaves ordenadas, para o mesmo corpo sempre gerar o mesmo hash. */
export function jsonCanonico(valor: unknown): string {
  if (Array.isArray(valor)) return `[${valor.map(jsonCanonico).join(",")}]`;
  if (valor !== null && typeof valor === "object") {
    const chaves = Object.keys(valor as object).sort();
    return `{${chaves.map((k) => `${JSON.stringify(k)}:${jsonCanonico((valor as Record<string, unknown>)[k])}`).join(",")}}`;
  }
  return JSON.stringify(valor);
}

export function hashCorpo(corpo: unknown): string {
  return createHash("sha256").update(jsonCanonico(corpo)).digest("hex");
}

export class ErroPrevia extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ErroPrevia";
  }
}

export class Previas {
  private readonly usadas = new Map<string, number>();

  constructor(
    private readonly segredo: Buffer,
    private readonly validadeMs: number,
    private readonly agora: () => number = Date.now,
  ) {}

  private assinar(ferramenta: string, expira: number, hash: string): string {
    return createHmac("sha256", this.segredo).update(`${ferramenta}\n${expira}\n${hash}`).digest("base64url");
  }

  emitir(ferramenta: string, corpo: unknown): { idPrevia: string; expiraEm: string } {
    const expira = this.agora() + this.validadeMs;
    return { idPrevia: `${expira}.${this.assinar(ferramenta, expira, hashCorpo(corpo))}`, expiraEm: new Date(expira).toISOString() };
  }

  /** Confere o id e o marca como usado. Lança ErroPrevia com a razão quando não vale. */
  consumir(ferramenta: string, corpo: unknown, idPrevia: string): void {
    const m = /^(\d{10,16})\.([A-Za-z0-9_-]{43})$/.exec(idPrevia);
    if (!m) throw new ErroPrevia("idPrevia inválido. Gere uma nova prévia (chame sem confirmar).");
    const expira = Number(m[1]);
    const esperado = Buffer.from(this.assinar(ferramenta, expira, hashCorpo(corpo)));
    const recebido = Buffer.from(m[2]);
    if (esperado.length !== recebido.length || !timingSafeEqual(esperado, recebido)) {
      throw new ErroPrevia(
        "A confirmação não corresponde à prévia: os argumentos mudaram ou o registro foi alterado no ERP desde a prévia. " +
          "Gere uma nova prévia e mostre ao usuário.",
      );
    }
    const agora = this.agora();
    if (agora > expira) throw new ErroPrevia("A prévia expirou. Gere uma nova prévia e peça a confirmação de novo.");
    if (this.usadas.has(idPrevia)) throw new ErroPrevia("Esta prévia já foi usada. Para gravar de novo, gere outra prévia.");
    for (const [id, exp] of this.usadas) if (exp < agora) this.usadas.delete(id);
    this.usadas.set(idPrevia, expira);
  }
}
