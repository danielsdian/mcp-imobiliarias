/**
 * Cliente HTTP da API Superlógica Imobiliárias, propositalmente limitado a GET.
 *
 * Não existe método para POST/PUT/DELETE: o servidor MCP é somente leitura por
 * construção, não apenas por convenção. Cada rota precisa estar na lista
 * READ_ONLY_PATHS para ser chamada.
 */

import type { Config } from "./config.js";

/** Rotas GET confirmadas na especificação oficial (SwaggerHub, v1.0.0). */
export const READ_ONLY_PATHS = [
  "/contratos",
  "/contratos/historico",
  "/imoveis",
  "/imoveis/cidades",
  "/imoveis/bairros",
  "/imoveis/encargos",
  "/imoveis/lancamentosiptu",
  "/manutencoes",
  "/vistorias",
  "/despesas",
  "/imoveisdespesa",
] as const;

export type ReadOnlyPath = (typeof READ_ONLY_PATHS)[number];

export type QueryValue = string | number | boolean | Array<string | number> | undefined | null;
export type QueryParams = Record<string, QueryValue>;

export class SuperlogicaApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "SuperlogicaApiError";
  }
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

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

export class SuperlogicaClient {
  private readonly fetchImpl: FetchLike;

  constructor(
    private readonly config: Pick<Config, "appToken" | "accessToken" | "baseUrl" | "timeoutMs">,
    fetchImpl?: FetchLike,
  ) {
    this.fetchImpl = fetchImpl ?? ((input, init) => fetch(input, init));
  }

  async get(path: ReadOnlyPath, params: QueryParams = {}): Promise<unknown> {
    if (!(READ_ONLY_PATHS as readonly string[]).includes(path)) {
      throw new SuperlogicaApiError(`Rota não permitida: ${path}`);
    }

    const url = `${this.config.baseUrl}${path}${buildQuery(params)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);

    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        method: "GET",
        headers: {
          Accept: "application/json",
          app_token: this.config.appToken,
          access_token: this.config.accessToken,
        },
        signal: controller.signal,
      });
    } catch (err) {
      if (controller.signal.aborted) {
        throw new SuperlogicaApiError(
          `A Superlógica não respondeu em ${this.config.timeoutMs} ms. Tente novamente ou filtre a consulta.`,
        );
      }
      throw new SuperlogicaApiError(`Falha de rede ao consultar a Superlógica: ${(err as Error).message}`);
    } finally {
      clearTimeout(timer);
    }

    const body = await response.text();

    if (!response.ok) {
      const hint =
        response.status === 401 || response.status === 403
          ? " Verifique o app_token/access_token e as permissões do usuário que gerou o token."
          : "";
      // O corpo é truncado e nunca inclui os headers enviados, para não vazar tokens.
      throw new SuperlogicaApiError(
        `A Superlógica respondeu HTTP ${response.status}.${hint} Detalhe: ${body.slice(0, 300)}`,
        response.status,
      );
    }

    if (body.trim() === "") return [];
    try {
      return JSON.parse(body);
    } catch {
      throw new SuperlogicaApiError("A Superlógica devolveu uma resposta que não é JSON.", response.status);
    }
  }
}
