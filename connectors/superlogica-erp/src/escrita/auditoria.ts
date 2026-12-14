// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Registro de auditoria das escritas. Cada evento é uma linha JSON:
 * - sempre em stderr, com o prefixo "[auditoria]" (em stdio, o stdout é o canal do MCP);
 * - e, se SUPERLOGICA_AUDITORIA_ARQUIVO estiver definida, acrescentada a esse arquivo (JSON Lines,
 *   permissão 600). O arquivo é a única coisa que o servidor grava em disco.
 *
 * O registro não guarda dado pessoal em texto aberto: IDs, flags e datas vão como estão;
 * textos livres (ST_*) viram tamanho + hash, para provar o que foi enviado sem repetir o conteúdo.
 * A gravação no ERP só acontece se o registro da tentativa for escrito: se o arquivo falhar, a
 * escrita é recusada.
 */

import { createHash } from "node:crypto";
import { appendFileSync } from "node:fs";
import { maskSensitive } from "@mcp-imobiliarias/core/mask.js";
import type { CorpoEscrita } from "./cliente.js";

export type EventoAuditoria = "previa" | "tentativa" | "sucesso" | "falha" | "recusada";

export interface RegistroAuditoria {
  evento: EventoAuditoria;
  ferramenta: string;
  metodo: string;
  rota: string;
  /** Últimos caracteres do idPrevia, para ligar prévia, tentativa e resultado. */
  previa?: string;
  campos?: Record<string, unknown>;
  hashCorpo?: string;
  statusHttp?: number;
  motivo?: string;
}

/** Resume o corpo para o log: textos livres viram tamanho e hash; o resto passa pela máscara LGPD. */
export function resumirCorpo(corpo: CorpoEscrita): Record<string, unknown> {
  return maskSensitive(resumir(corpo)) as Record<string, unknown>;
}

function resumir(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === "string" && /^(ST_|NOME)/i.test(k)) {
      out[k] = { tamanho: v.length, sha256: createHash("sha256").update(v).digest("hex").slice(0, 16) };
    } else if (Array.isArray(v)) {
      out[k] = v.map((item) => (item !== null && typeof item === "object" ? resumir(item as Record<string, unknown>) : item));
    } else {
      out[k] = v;
    }
  }
  return out;
}

export type Escritor = (linha: string) => void;

export class Auditoria {
  constructor(
    private readonly operador: string,
    private readonly arquivo?: string,
    private readonly stderr: Escritor = (l) => process.stderr.write(`[auditoria] ${l}\n`),
    private readonly anexar: (arquivo: string, linha: string) => void = (a, l) =>
      appendFileSync(a, `${l}\n`, { encoding: "utf8", mode: 0o600 }),
    private readonly agora: () => Date = () => new Date(),
  ) {}

  /** Registra o evento. Lança erro se o arquivo de auditoria não puder ser escrito. */
  registrar(r: RegistroAuditoria): void {
    const linha = JSON.stringify({ ts: this.agora().toISOString(), operador: this.operador, ...r });
    this.stderr(linha);
    if (this.arquivo) this.anexar(this.arquivo, linha);
  }
}
