// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * GET HTTP compartilhado pelos clientes. Não existe função para outros métodos.
 * Mensagens de erro nunca incluem os headers enviados (onde ficam os tokens).
 */

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export type QueryValue = string | number | boolean | Array<string | number> | undefined | null;
export type QueryParams = Record<string, QueryValue>;

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** Parâmetros de URL que carregam credenciais e nunca devem aparecer em mensagens de erro. */
const SENSITIVE_PARAMS = ["access_token", "app_token", "token", "secret", "key"];
const SENSITIVE_PARAM_PATTERN = new RegExp(
  `([?&;\\s"'(]|^)(${SENSITIVE_PARAMS.join("|")})=[^&\\s"')]*`,
  "gi",
);

/** Troca o valor de parâmetros sensíveis (access_token=..., key=...) por [OCULTO]. */
export function redactSecrets(text: string): string {
  return text.replace(SENSITIVE_PARAM_PATTERN, (_m, sep: string, name: string) => `${sep}${name}=[OCULTO]`);
}

export const defaultFetch: FetchLike = (input, init) => fetch(input, init);

export function buildQuery(params: QueryParams): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    if (Array.isArray(value)) {
      // Padrão PHP (usado pela Superlógica) para arrays: chave[]=1&chave[]=2
      for (const item of value) search.append(`${key}[]`, String(item));
    } else if (typeof value === "boolean") {
      search.append(key, value ? "1" : "0");
    } else {
      search.append(key, String(value));
    }
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

export interface RequestOptions {
  /** Nome do sistema, usado nas mensagens de erro ("A Superlógica"...). */
  service: string;
  timeoutMs: number;
  fetchImpl: FetchLike;
}

/** Faz um GET e devolve o JSON. */
export async function getJson(
  url: string,
  headers: Record<string, string>,
  opts: RequestOptions,
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs);

  let response: Response;
  try {
    response = await opts.fetchImpl(url, {
      method: "GET",
      // Nunca segue redirecionamento: evitaria SSRF e o reenvio dos headers de autenticação.
      redirect: "error",
      headers: { Accept: "application/json", ...headers },
      signal: controller.signal,
    });
  } catch (err) {
    if (controller.signal.aborted) {
      throw new ApiError(
        `${opts.service} não respondeu em ${opts.timeoutMs} ms. Tente novamente ou filtre a consulta.`,
      );
    }
    throw new ApiError(`Falha de rede ao consultar ${opts.service}: ${redactSecrets((err as Error).message)}`);
  } finally {
    clearTimeout(timer);
  }

  const body = await response.text();

  if (!response.ok) {
    const hint =
      response.status === 401 || response.status === 403
        ? " Verifique o token e as permissões do usuário que o gerou."
        : "";
    throw new ApiError(
      `${opts.service} respondeu HTTP ${response.status}.${hint} Detalhe: ${redactSecrets(body.slice(0, 300))}`,
      response.status,
    );
  }

  if (body.trim() === "") return [];
  try {
    return JSON.parse(body);
  } catch {
    throw new ApiError(`${opts.service} devolveu uma resposta que não é JSON.`, response.status);
  }
}
