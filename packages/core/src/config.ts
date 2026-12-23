// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Leitura de configuração comum aos conectores Node.
 * Credenciais vêm só de variáveis de ambiente; nada é lido de arquivos.
 */

export interface CommonConfig {
  timeoutMs: number;
  maxResponseChars: number;
  maskSensitive: boolean;
  /** Nome do conector no cliente (MCP_NOME), para distinguir instâncias da mesma imagem. */
  nomeExibicao?: string;
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

export type Env = NodeJS.ProcessEnv;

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

/** Variáveis comuns. Os nomes MCP_* são os atuais; SUPERLOGICA_* continuam aceitos por compatibilidade. */
export function loadCommonConfig(env: Env): CommonConfig {
  const pick = (name: string) => env[`MCP_${name}`] ?? env[`SUPERLOGICA_${name}`];
  return {
    timeoutMs: parsePositiveInt("MCP_TIMEOUT_MS", pick("TIMEOUT_MS"), 20_000),
    maxResponseChars: parsePositiveInt("MCP_MAX_RESPONSE_CHARS", pick("MAX_RESPONSE_CHARS"), 40_000),
    maskSensitive: parseBool(pick("MASK_SENSITIVE"), true),
    nomeExibicao: env.MCP_NOME?.trim() || undefined,
  };
}

export function httpsUrl(name: string, raw: string | undefined, fallback: string): string {
  let url = raw?.trim() || fallback;
  while (url.endsWith("/")) url = url.slice(0, -1);
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new ConfigError(`${name} inválida: "${url}".`);
  }
  if (parsed.protocol !== "https:") throw new ConfigError(`${name} deve usar HTTPS.`);
  return url;
}

/** Exige todas as variáveis listadas e devolve os valores na mesma ordem. */
export function required(env: Env, label: string, names: string[]): string[] {
  const values = names.map((n) => env[n]?.trim() ?? "");
  const missing = names.filter((_, i) => !values[i]);
  if (missing.length > 0) {
    throw new ConfigError(`${label}: faltam as variáveis ${missing.join(", ")}. Veja o README.`);
  }
  return values;
}
