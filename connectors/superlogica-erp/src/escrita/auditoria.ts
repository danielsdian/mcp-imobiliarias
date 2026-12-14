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
import {
  AuditoriaEscrita,
  type Escritor,
  type EventoAuditoria,
  type RegistroBase,
} from "@mcp-imobiliarias/core/escrita.js";
import { maskSensitive } from "@mcp-imobiliarias/core/mask.js";
import type { CorpoEscrita } from "./cliente.js";

export type { Escritor, EventoAuditoria };

export interface RegistroAuditoria extends RegistroBase {
  campos?: Record<string, unknown>;
  hashCorpo?: string;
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
      out[k] = v.map((item) =>
        item !== null && typeof item === "object" ? resumir(item as Record<string, unknown>) : item,
      );
    } else {
      out[k] = v;
    }
  }
  return out;
}

export class Auditoria extends AuditoriaEscrita<RegistroAuditoria> {
  constructor(
    operador: string,
    arquivo?: string,
    stderr?: Escritor,
    anexar?: (arquivo: string, linha: string) => void,
    agora?: () => Date,
  ) {
    super("superlogica-erp", operador, arquivo, stderr, anexar, agora);
  }
}
