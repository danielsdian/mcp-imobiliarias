// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Configuração da escrita no ERP. Desligada por padrão: sem SUPERLOGICA_ESCRITA, nenhuma
 * ferramenta de escrita é registrada e o servidor continua somente leitura.
 */

import { randomBytes } from "node:crypto";
import { ConfigError, type Env } from "@mcp-imobiliarias/core/config.js";

/** Operações de escrita existentes. Cada uma é uma ferramenta e uma rota fixa. */
export const OPERACOES_ESCRITA = ["adicionar_historico_contrato", "cadastrar_manutencao", "atualizar_manutencao"] as const;
export type OperacaoEscrita = (typeof OPERACOES_ESCRITA)[number];

export interface EscritaConfig {
  /** Operações ligadas. Vazio = escrita desligada. */
  operacoes: OperacaoEscrita[];
  /** Tokens usados só nas escritas (podem ser os mesmos da leitura, com aviso). */
  appToken: string;
  accessToken: string;
  /** true quando SUPERLOGICA_ESCRITA_ACCESS_TOKEN não foi informado e o token de leitura é reaproveitado. */
  tokenCompartilhado: boolean;
  /** Chave HMAC que assina as prévias. */
  segredoPrevia: Buffer;
  /** Validade de uma prévia, em milissegundos. */
  validadePreviaMs: number;
  /** Arquivo JSON Lines de auditoria (opcional; o registro em stderr é sempre feito). */
  arquivoAuditoria?: string;
  /** Rótulo de quem opera o conector, gravado na auditoria. */
  operador: string;
}

export const ESCRITA_DESLIGADA: EscritaConfig = {
  operacoes: [],
  appToken: "",
  accessToken: "",
  tokenCompartilhado: false,
  segredoPrevia: Buffer.alloc(0),
  validadePreviaMs: 0,
  operador: "",
};

const LIGADO = new Set(["1", "true", "sim", "todas", "on", "yes"]);
const DESLIGADO = new Set(["", "0", "false", "nao", "não", "off", "no"]);

/**
 * SUPERLOGICA_ESCRITA aceita "1" (todas as operações) ou uma lista separada por vírgulas
 * (ex.: "cadastrar_manutencao,atualizar_manutencao"). Qualquer nome desconhecido é erro,
 * para um erro de digitação não passar despercebido.
 */
export function loadEscritaConfig(env: Env, leitura: { appToken: string; accessToken: string }): EscritaConfig {
  const bruto = (env.SUPERLOGICA_ESCRITA ?? "").trim().toLowerCase();
  if (DESLIGADO.has(bruto)) return ESCRITA_DESLIGADA;

  let operacoes: OperacaoEscrita[];
  if (LIGADO.has(bruto)) {
    operacoes = [...OPERACOES_ESCRITA];
  } else {
    const nomes = bruto.split(",").map((n) => n.trim()).filter(Boolean);
    const invalidos = nomes.filter((n) => !(OPERACOES_ESCRITA as readonly string[]).includes(n));
    if (invalidos.length > 0) {
      throw new ConfigError(
        `SUPERLOGICA_ESCRITA: operação desconhecida (${invalidos.join(", ")}). Use 1 ou uma lista de: ${OPERACOES_ESCRITA.join(", ")}.`,
      );
    }
    operacoes = [...new Set(nomes)] as OperacaoEscrita[];
  }

  const accessToken = env.SUPERLOGICA_ESCRITA_ACCESS_TOKEN?.trim() ?? "";
  const appToken = env.SUPERLOGICA_ESCRITA_APP_TOKEN?.trim() || leitura.appToken;

  const segredo = env.SUPERLOGICA_ESCRITA_SEGREDO?.trim() ?? "";
  if (segredo !== "" && segredo.length < 32) {
    throw new ConfigError("SUPERLOGICA_ESCRITA_SEGREDO deve ter ao menos 32 caracteres (ex.: openssl rand -hex 32).");
  }

  const minutos = env.SUPERLOGICA_ESCRITA_VALIDADE_MIN?.trim() ?? "";
  const validade = minutos === "" ? 10 : Number(minutos);
  if (!Number.isInteger(validade) || validade < 1 || validade > 60) {
    throw new ConfigError("SUPERLOGICA_ESCRITA_VALIDADE_MIN deve ser um inteiro de 1 a 60.");
  }

  return {
    operacoes,
    appToken,
    accessToken: accessToken || leitura.accessToken,
    tokenCompartilhado: accessToken === "",
    segredoPrevia: segredo ? Buffer.from(segredo, "utf8") : randomBytes(32),
    validadePreviaMs: validade * 60_000,
    arquivoAuditoria: env.SUPERLOGICA_AUDITORIA_ARQUIVO?.trim() || undefined,
    operador: (env.SUPERLOGICA_ESCRITA_OPERADOR?.trim() || "nao-informado").slice(0, 80),
  };
}
