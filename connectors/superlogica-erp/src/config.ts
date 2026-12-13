import { type CommonConfig, type Env, httpsUrl, loadCommonConfig, required } from "@mcp-imobiliarias/core/config.js";

export const DEFAULT_BASE_URL = "https://apps.superlogica.net/imobiliaria/api";

export interface SuperlogicaConfig {
  appToken: string;
  accessToken: string;
  baseUrl: string;
}

export type ErpConfig = CommonConfig & SuperlogicaConfig;

export function loadErpConfig(env: Env = process.env): ErpConfig {
  const [appToken, accessToken] = required(env, "ERP Superlógica", ["SUPERLOGICA_APP_TOKEN", "SUPERLOGICA_ACCESS_TOKEN"]);
  return {
    ...loadCommonConfig(env),
    appToken,
    accessToken,
    baseUrl: httpsUrl("SUPERLOGICA_BASE_URL", env.SUPERLOGICA_BASE_URL, DEFAULT_BASE_URL),
  };
}
