/**
 * Configuração lida exclusivamente de variáveis de ambiente.
 * Nenhuma credencial deve ser escrita em código ou em arquivos versionados.
 */

export const DEFAULT_BASE_URL = "https://apps.superlogica.net/imobiliaria/api";

export interface Config {
  appToken: string;
  accessToken: string;
  baseUrl: string;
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

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const appToken = env.SUPERLOGICA_APP_TOKEN?.trim() ?? "";
  const accessToken = env.SUPERLOGICA_ACCESS_TOKEN?.trim() ?? "";

  const missing = [
    !appToken && "SUPERLOGICA_APP_TOKEN",
    !accessToken && "SUPERLOGICA_ACCESS_TOKEN",
  ].filter(Boolean);
  if (missing.length > 0) {
    throw new ConfigError(
      `Variáveis de ambiente obrigatórias ausentes: ${missing.join(", ")}. ` +
        "Veja o README para configurar o Claude Desktop.",
    );
  }

  const baseUrl = (env.SUPERLOGICA_BASE_URL?.trim() || DEFAULT_BASE_URL).replace(/\/+$/, "");
  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new ConfigError(`SUPERLOGICA_BASE_URL inválida: "${baseUrl}".`);
  }
  if (parsed.protocol !== "https:") {
    throw new ConfigError("SUPERLOGICA_BASE_URL deve usar HTTPS.");
  }

  return {
    appToken,
    accessToken,
    baseUrl,
    timeoutMs: parsePositiveInt("SUPERLOGICA_TIMEOUT_MS", env.SUPERLOGICA_TIMEOUT_MS, 20_000),
    maxResponseChars: parsePositiveInt(
      "SUPERLOGICA_MAX_RESPONSE_CHARS",
      env.SUPERLOGICA_MAX_RESPONSE_CHARS,
      60_000,
    ),
    maskSensitive: parseBool(env.SUPERLOGICA_MASK_SENSITIVE, true),
  };
}
