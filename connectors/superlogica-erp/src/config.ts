// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
import { type CommonConfig, type Env, httpsUrl, loadCommonConfig, required } from "@mcp-imobiliarias/core/config.js";
import { type EscritaConfig, loadEscritaConfig } from "./escrita/config.js";

export const DEFAULT_BASE_URL = "https://apps.superlogica.net/imobiliaria/api";
/** API Financeiro da Superlógica: mesma licença e mesmos tokens do ERP. */
export const DEFAULT_FINANCEIRO_BASE_URL = "https://api.superlogica.net/v2/financeiro";

/** Chamadas simultâneas e intervalo mínimo entre o início de cada uma. */
export interface RitmoConfig {
  concorrencia: number;
  intervaloMs: number;
}

/**
 * Recomendação do suporte da Superlógica (dez/2026) para rotinas em lote: de 5 a 10 requisições
 * simultâneas, com 200 a 500 ms entre elas. Ficamos abaixo do mínimo de simultâneas.
 */
export const RITMO_PADRAO: RitmoConfig = { concorrencia: 4, intervaloMs: 250 };

export interface SuperlogicaConfig {
  appToken: string;
  accessToken: string;
  baseUrl: string;
  financeiroBaseUrl: string;
  /** Ausente: sem limitador (testes). loadErpConfig sempre preenche com RITMO_PADRAO. */
  ritmo?: RitmoConfig;
}

export type ErpConfig = CommonConfig &
  SuperlogicaConfig & {
    /** Escrita no ERP. Ausente ou sem operações = somente leitura (o padrão). */
    escrita?: EscritaConfig;
  };

export function loadErpConfig(env: Env = process.env): ErpConfig {
  const [appToken, accessToken] = required(env, "ERP Superlógica", [
    "SUPERLOGICA_APP_TOKEN",
    "SUPERLOGICA_ACCESS_TOKEN",
  ]);
  return {
    ...loadCommonConfig(env),
    appToken,
    accessToken,
    baseUrl: httpsUrl("SUPERLOGICA_BASE_URL", env.SUPERLOGICA_BASE_URL, DEFAULT_BASE_URL),
    financeiroBaseUrl: httpsUrl(
      "SUPERLOGICA_FINANCEIRO_BASE_URL",
      env.SUPERLOGICA_FINANCEIRO_BASE_URL,
      DEFAULT_FINANCEIRO_BASE_URL,
    ),
    ritmo: RITMO_PADRAO,
    escrita: loadEscritaConfig(env, { appToken, accessToken }),
  };
}
