/**
 * Configuração lida exclusivamente de variáveis de ambiente.
 * Nenhuma credencial deve ser escrita em código ou em arquivos versionados.
 *
 * Cada fonte de dados é opcional e só é ligada quando as credenciais dela
 * estão presentes. É preciso configurar pelo menos uma.
 */

export const DEFAULT_BASE_URL = "https://apps.superlogica.net/imobiliaria/api";
export const DEFAULT_ARBO_IMOVEIS_URL = "https://app-integracao.arboimoveis.com/api";
export const DEFAULT_ARBO_LEADS_URL = "https://8cjlgzfyye.execute-api.sa-east-1.amazonaws.com/production";

export interface SuperlogicaConfig {
  appToken: string;
  accessToken: string;
  baseUrl: string;
}

export interface ArboConfig {
  imoveisToken?: string;
  leadsToken?: string;
  imoveisBaseUrl: string;
  leadsBaseUrl: string;
}

export interface GoogleConfig {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
}

export interface Config {
  superlogica?: SuperlogicaConfig;
  arbo?: ArboConfig;
  google?: GoogleConfig;
  timeoutMs: number;
  maxResponseChars: number;
  maskSensitive: boolean;
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

function parsePositiveInt(name: string, raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    throw new ConfigError(`${name} deve ser um número inteiro positivo (recebido: "${raw}").`);
  }
  return value;
}

function parseBool(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined || raw.trim() === "") return fallback;
  return !["0", "false", "nao", "não", "no", "off"].includes(raw.trim().toLowerCase());
}

function httpsUrl(name: string, raw: string | undefined, fallback: string): string {
  const url = (raw?.trim() || fallback).replace(/\/+$/, "");
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new ConfigError(`${name} inválida: "${url}".`);
  }
  if (parsed.protocol !== "https:") throw new ConfigError(`${name} deve usar HTTPS.`);
  return url;
}

/** Lê um grupo de variáveis: todas presentes = ligado; nenhuma = desligado; parcial = erro. */
function group(env: NodeJS.ProcessEnv, label: string, names: string[]): string[] | undefined {
  const values = names.map((n) => env[n]?.trim() ?? "");
  const present = values.filter(Boolean).length;
  if (present === 0) return undefined;
  if (present < names.length) {
    const missing = names.filter((_, i) => !values[i]);
    throw new ConfigError(`${label}: faltam as variáveis ${missing.join(", ")}.`);
  }
  return values;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const sl = group(env, "Superlógica ERP", ["SUPERLOGICA_APP_TOKEN", "SUPERLOGICA_ACCESS_TOKEN"]);
  const superlogica: SuperlogicaConfig | undefined = sl && {
    appToken: sl[0],
    accessToken: sl[1],
    baseUrl: httpsUrl("SUPERLOGICA_BASE_URL", env.SUPERLOGICA_BASE_URL, DEFAULT_BASE_URL),
  };

  const imoveisToken = env.ARBO_IMOVEIS_TOKEN?.trim() || undefined;
  const leadsToken = env.ARBO_LEADS_TOKEN?.trim() || undefined;
  const arbo: ArboConfig | undefined =
    imoveisToken || leadsToken
      ? {
          imoveisToken,
          leadsToken,
          imoveisBaseUrl: httpsUrl("ARBO_IMOVEIS_BASE_URL", env.ARBO_IMOVEIS_BASE_URL, DEFAULT_ARBO_IMOVEIS_URL),
          leadsBaseUrl: httpsUrl("ARBO_LEADS_BASE_URL", env.ARBO_LEADS_BASE_URL, DEFAULT_ARBO_LEADS_URL),
        }
      : undefined;

  const g = group(env, "Google Contatos", ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REFRESH_TOKEN"]);
  const google: GoogleConfig | undefined = g && { clientId: g[0], clientSecret: g[1], refreshToken: g[2] };

  if (!superlogica && !arbo && !google) {
    throw new ConfigError(
      "Nenhuma fonte de dados configurada. Defina SUPERLOGICA_APP_TOKEN e SUPERLOGICA_ACCESS_TOKEN " +
        "(ERP), ARBO_IMOVEIS_TOKEN e/ou ARBO_LEADS_TOKEN (CRM) ou as variáveis GOOGLE_* (contatos). " +
        "Veja o README.",
    );
  }

  return {
    superlogica,
    arbo,
    google,
    timeoutMs: parsePositiveInt("SUPERLOGICA_TIMEOUT_MS", env.SUPERLOGICA_TIMEOUT_MS, 20_000),
    maxResponseChars: parsePositiveInt(
      "SUPERLOGICA_MAX_RESPONSE_CHARS",
      env.SUPERLOGICA_MAX_RESPONSE_CHARS,
      60_000,
    ),
    maskSensitive: parseBool(env.SUPERLOGICA_MASK_SENSITIVE, true),
  };
}
