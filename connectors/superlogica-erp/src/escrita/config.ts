// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Configuração da escrita no ERP. Desligada por padrão: sem SUPERLOGICA_ESCRITA, nenhuma
 * ferramenta de escrita é registrada e o servidor continua somente leitura.
 */

import { randomBytes } from "node:crypto";
import { ConfigError, type Env } from "@mcp-imobiliarias/core/config.js";
import { CATALOGO } from "./catalogo.js";

/** Operações com ferramenta própria (campos amigáveis), de baixo risco. */
export const OPERACOES_BASICAS = [
  "adicionar_historico_contrato",
  "cadastrar_manutencao",
  "atualizar_manutencao",
] as const;

/** Todas as operações de escrita existentes. Cada uma é uma ferramenta e uma rota fixa. */
export const OPERACOES_ESCRITA: readonly string[] = [...OPERACOES_BASICAS, ...CATALOGO.map((o) => o.name)];
export type OperacaoEscrita = string;

/** Operações que mexem com dinheiro ou desfazem lançamentos. */
export const OPERACOES_FINANCEIRAS: readonly string[] = CATALOGO.filter((o) => o.risco === "financeiro").map(
  (o) => o.name,
);
const OPERACOES_PADRAO = OPERACOES_ESCRITA.filter((n) => !OPERACOES_FINANCEIRAS.includes(n));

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
  /** Teto, em reais, de qualquer valor enviado por uma operação financeira. */
  valorMaximo: number;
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
  valorMaximo: 0,
  operador: "",
};

const LIGADO = new Set(["1", "true", "sim", "todas", "on", "yes"]);
const DESLIGADO = new Set(["", "0", "false", "nao", "não", "off", "no"]);

/**
 * SUPERLOGICA_ESCRITA aceita "1" (todas as operações SEM dinheiro) ou uma lista separada por
 * vírgulas (ex.: "cadastrar_manutencao,atualizar_manutencao"). Na lista, "financeiro" liga todas as
 * financeiras. Qualquer nome desconhecido é erro, para um erro de digitação não passar despercebido.
 *
 * Operações financeiras (dinheiro ou desfazer lançamentos) nunca entram pelo "1": precisam estar na
 * lista E de SUPERLOGICA_ESCRITA_FINANCEIRA=1. Sem as duas, o servidor não inicia.
 */
export function loadEscritaConfig(env: Env, leitura: { appToken: string; accessToken: string }): EscritaConfig {
  const bruto = (env.SUPERLOGICA_ESCRITA ?? "").trim().toLowerCase();
  if (DESLIGADO.has(bruto)) return ESCRITA_DESLIGADA;

  let operacoes: OperacaoEscrita[];
  if (LIGADO.has(bruto)) {
    operacoes = [...OPERACOES_PADRAO];
  } else {
    const nomes = bruto
      .split(",")
      .map((n) => n.trim())
      .filter(Boolean)
      .flatMap((n) => (n === "financeiro" ? [...OPERACOES_FINANCEIRAS] : LIGADO.has(n) ? [...OPERACOES_PADRAO] : [n]));
    const invalidos = nomes.filter((n) => !OPERACOES_ESCRITA.includes(n));
    if (invalidos.length > 0) {
      throw new ConfigError(
        `SUPERLOGICA_ESCRITA: operação desconhecida (${invalidos.join(", ")}). Use 1, "financeiro" ou nomes de ferramentas de escrita (veja o README do conector).`,
      );
    }
    operacoes = OPERACOES_ESCRITA.filter((n) => nomes.includes(n));
  }

  const financeiras = operacoes.filter((n) => OPERACOES_FINANCEIRAS.includes(n));
  const financeiraLiberada = LIGADO.has((env.SUPERLOGICA_ESCRITA_FINANCEIRA ?? "").trim().toLowerCase());
  if (financeiras.length > 0 && !financeiraLiberada) {
    throw new ConfigError(
      `SUPERLOGICA_ESCRITA lista operações que mexem com dinheiro (${financeiras.join(", ")}). ` +
        "Para ligá-las, defina também SUPERLOGICA_ESCRITA_FINANCEIRA=1.",
    );
  }

  const tetoBruto = env.SUPERLOGICA_ESCRITA_VALOR_MAXIMO?.trim() ?? "";
  const valorMaximo = tetoBruto === "" ? 5000 : Number(tetoBruto.replace(",", "."));
  if (!Number.isFinite(valorMaximo) || valorMaximo <= 0) {
    throw new ConfigError("SUPERLOGICA_ESCRITA_VALOR_MAXIMO deve ser um valor positivo em reais (ex.: 5000).");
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
    valorMaximo,
    arquivoAuditoria: env.SUPERLOGICA_AUDITORIA_ARQUIVO?.trim() || undefined,
    operador: (env.SUPERLOGICA_ESCRITA_OPERADOR?.trim() || "nao-informado").slice(0, 80),
  };
}
