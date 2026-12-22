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
const SENSITIVE_PARAM_PATTERN = new RegExp(`([?&;\\s"'(]|^)(${SENSITIVE_PARAMS.join("|")})=[^&\\s"')]*`, "gi");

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

export interface RetryOptions {
  /** Total de tentativas, contando a primeira (2 = uma nova tentativa). */
  tentativas: number;
  /** Espera antes da primeira nova tentativa; dobra a cada uma. */
  esperaBaseMs: number;
  /** Teto de cada espera, inclusive a pedida pelo Retry-After. */
  esperaMaximaMs: number;
  /** Troca a espera real (testes). */
  esperar?: (ms: number) => Promise<void>;
}

export interface RequestOptions {
  /** Nome do sistema, usado nas mensagens de erro ("A Superlógica"...). */
  service: string;
  timeoutMs: number;
  fetchImpl: FetchLike;
  /**
   * Repete o GET quando a infraestrutura do sistema barra uma rajada (HTTP 429, ou 403 vindo do
   * Cloudflare). Sem isso, o erro sobe na primeira resposta. 403 da própria aplicação não é repetido.
   */
  retry?: RetryOptions;
}

const dormir = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** 403 do Cloudflare/WAF (bloqueio de rajada), não da aplicação (token ou permissão). */
export function bloqueioDeInfraestrutura(response: Response, body: string): boolean {
  if (response.status === 429) return true;
  if (response.status !== 403) return false;
  if (response.headers.get("cf-mitigated")) return true;
  const servidor = response.headers.get("server") ?? "";
  const tipo = response.headers.get("content-type") ?? "";
  if (/cloudflare/i.test(servidor) && !/json/i.test(tipo)) return true;
  return /<html/i.test(body) && /cloudflare/i.test(body);
}

/** Espera do Retry-After (segundos ou data HTTP), se vier e for válida. */
function retryAfterMs(response: Response): number | undefined {
  const valor = response.headers.get("retry-after")?.trim();
  if (!valor) return undefined;
  if (/^\d+$/.test(valor)) return Number(valor) * 1000;
  const data = Date.parse(valor);
  return Number.isNaN(data) ? undefined : Math.max(0, data - Date.now());
}

function esperaDaTentativa(response: Response, tentativa: number, retry: RetryOptions): number {
  const pedida = retryAfterMs(response);
  const calculada = retry.esperaBaseMs * 2 ** (tentativa - 1);
  return Math.min(pedida ?? calculada, retry.esperaMaximaMs);
}

/** Faz um GET e devolve o JSON. Com `retry`, repete quando a infraestrutura barra uma rajada. */
export async function getJson(url: string, headers: Record<string, string>, opts: RequestOptions): Promise<unknown> {
  const tentativas = Math.max(1, opts.retry?.tentativas ?? 1);
  for (let tentativa = 1; ; tentativa++) {
    const { response, body } = await umGet(url, headers, opts);
    if (response.ok) return lerJson(body, response.status, opts.service);
    const bloqueio = bloqueioDeInfraestrutura(response, body);
    if (bloqueio && opts.retry && tentativa < tentativas) {
      await (opts.retry.esperar ?? dormir)(esperaDaTentativa(response, tentativa, opts.retry));
      continue;
    }
    throw erroHttp(response.status, body, bloqueio, opts.service);
  }
}

async function umGet(
  url: string,
  headers: Record<string, string>,
  opts: RequestOptions,
): Promise<{ response: Response; body: string }> {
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

  return { response, body: await response.text() };
}

function erroHttp(status: number, body: string, bloqueio: boolean, service: string): ApiError {
  const hint = bloqueio
    ? " Limite de requisições em rajada: aguarde alguns segundos e repita, ou reduza o período consultado."
    : status === 401 || status === 403
      ? " Verifique o token e as permissões do usuário que o gerou."
      : "";
  return new ApiError(
    `${service} respondeu HTTP ${status}.${hint} Detalhe: ${redactSecrets(body.slice(0, 300))}`,
    status,
  );
}

function lerJson(body: string, status: number, service: string): unknown {
  if (body.trim() === "") return [];
  try {
    return JSON.parse(body);
  } catch {
    throw new ApiError(`${service} devolveu uma resposta que não é JSON.`, status);
  }
}
