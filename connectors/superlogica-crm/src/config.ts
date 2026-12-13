import { type CommonConfig, ConfigError, type Env, httpsUrl, loadCommonConfig } from "@mcp-imobiliarias/core/config.js";

export const DEFAULT_ARBO_IMOVEIS_URL = "https://app-integracao.arboimoveis.com/api";
export const DEFAULT_ARBO_LEADS_URL = "https://8cjlgzfyye.execute-api.sa-east-1.amazonaws.com/production";

export interface ArboConfig {
  imoveisToken?: string;
  leadsToken?: string;
  imoveisBaseUrl: string;
  leadsBaseUrl: string;
}

export type CrmConfig = CommonConfig & ArboConfig;

/** Os dois tokens são independentes: o servidor liga só as ferramentas das APIs configuradas. */
export function loadCrmConfig(env: Env = process.env): CrmConfig {
  const imoveisToken = env.ARBO_IMOVEIS_TOKEN?.trim() || undefined;
  const leadsToken = env.ARBO_LEADS_TOKEN?.trim() || undefined;
  if (!imoveisToken && !leadsToken) {
    throw new ConfigError("CRM Arbo: defina ARBO_IMOVEIS_TOKEN e/ou ARBO_LEADS_TOKEN. Veja o README.");
  }
  return {
    ...loadCommonConfig(env),
    imoveisToken,
    leadsToken,
    imoveisBaseUrl: httpsUrl("ARBO_IMOVEIS_BASE_URL", env.ARBO_IMOVEIS_BASE_URL, DEFAULT_ARBO_IMOVEIS_URL),
    leadsBaseUrl: httpsUrl("ARBO_LEADS_BASE_URL", env.ARBO_LEADS_BASE_URL, DEFAULT_ARBO_LEADS_URL),
  };
}
