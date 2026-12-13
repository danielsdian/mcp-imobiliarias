/**
 * Cliente HTTP da API Superlógica Imobiliárias (ERP), propositalmente limitado a GET.
 *
 * Não existe método para POST/PUT/DELETE: o servidor MCP é somente leitura por
 * construção, não apenas por convenção. Cada rota precisa estar na lista
 * READ_ONLY_PATHS para ser chamada.
 */

import type { SuperlogicaConfig } from "./config.js";
import { ApiError, buildQuery, defaultFetch, type FetchLike, type QueryParams, getJson } from "@mcp-imobiliarias/core/http.js";

export { buildQuery, type FetchLike, type QueryParams } from "@mcp-imobiliarias/core/http.js";
export { ApiError as SuperlogicaApiError } from "@mcp-imobiliarias/core/http.js";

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

export class SuperlogicaClient {
  constructor(
    private readonly config: SuperlogicaConfig & { timeoutMs: number },
    private readonly fetchImpl: FetchLike = defaultFetch,
  ) {}

  async get(path: ReadOnlyPath, params: QueryParams = {}): Promise<unknown> {
    if (!(READ_ONLY_PATHS as readonly string[]).includes(path)) {
      throw new ApiError(`Rota não permitida: ${path}`);
    }
    return getJson(
      `${this.config.baseUrl}${path}${buildQuery(params)}`,
      { app_token: this.config.appToken, access_token: this.config.accessToken },
      { service: "A Superlógica", timeoutMs: this.config.timeoutMs, fetchImpl: this.fetchImpl },
    );
  }
}
