// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Cliente HTTP de LEITURA da API Superlógica Imobiliárias (ERP), propositalmente limitado a GET.
 *
 * Não existe método para POST/PUT/DELETE aqui: a escrita fica separada, em escrita/cliente.ts,
 * com rotas fixas, prévia, confirmação e auditoria. Cada rota de leitura precisa estar na lista
 * READ_ONLY_PATHS (API Imobiliárias) ou FINANCEIRO_PATHS (API Financeiro) para ser chamada.
 */

import type { SuperlogicaConfig } from "./config.js";
import { ApiError, buildQuery, defaultFetch, type FetchLike, type QueryParams, getJson } from "@mcp-imobiliarias/core/http.js";

export { buildQuery, type FetchLike, type QueryParams } from "@mcp-imobiliarias/core/http.js";
export { ApiError as SuperlogicaApiError } from "@mcp-imobiliarias/core/http.js";

/** Rotas GET da API Imobiliárias (especificação oficial no SwaggerHub, v1.0.0, e testes com a API real). */
export const READ_ONLY_PATHS = [
  "/contratos",
  "/contratos/historico",
  "/imoveis",
  "/imoveis/cidades",
  "/imoveis/bairros",
  "/imoveis/encargos",
  "/imoveis/lancamentosiptu",
  "/manutencoes",
  "/manutencoes/historico",
  "/manutencoes/fornecedores",
  "/manutencoes/orcamentos",
  "/vistorias",
  "/vistorias/modelos",
  "/vistorias/historico",
  "/despesas",
  "/imoveisdespesa",
  "/imoveisdespesa/listar",
  "/cobrancas",
  // Cadastro de pessoas (fora do SwaggerHub; rotas usadas por integrações públicas, mesmos tokens).
  "/pessoas",
  "/proprietarios",
  "/locatarios",
  "/fiadores",
  "/corretores",
] as const;

export type ReadOnlyPath = (typeof READ_ONLY_PATHS)[number];

/**
 * Rotas GET da API Financeiro (api.superlogica.net/v2/financeiro), que aceita os
 * mesmos tokens do ERP. Todas conferidas com a API real (algumas não estão na
 * documentação pública: /despesas, /planocontas e /formasdepagamento).
 */
export const FINANCEIRO_PATHS = [
  "/inadimplencia",
  "/caixa",
  "/caixa/saldo",
  "/contabancos",
  "/cobranca",
  "/despesas",
  "/planocontas",
  "/centrocustos",
  "/fornecedores",
  "/clientes",
  "/clientes/inadimplencia",
  "/clientes/adimplentes",
  "/composicao",
  "/notafiscal",
  "/formasdepagamento",
] as const;

export type FinanceiroPath = (typeof FINANCEIRO_PATHS)[number];

export class SuperlogicaClient {
  constructor(
    private readonly config: SuperlogicaConfig & { timeoutMs: number },
    private readonly fetchImpl: FetchLike = defaultFetch,
  ) {}

  /** GET na API Imobiliárias. */
  async get(path: ReadOnlyPath, params: QueryParams = {}): Promise<unknown> {
    if (!(READ_ONLY_PATHS as readonly string[]).includes(path)) {
      throw new ApiError(`Rota não permitida: ${path}`);
    }
    return this.request(this.config.baseUrl, path, params, "A Superlógica");
  }

  /** GET na API Financeiro (mesmos tokens). */
  async getFinanceiro(path: FinanceiroPath, params: QueryParams = {}): Promise<unknown> {
    if (!(FINANCEIRO_PATHS as readonly string[]).includes(path)) {
      throw new ApiError(`Rota não permitida: ${path}`);
    }
    return this.request(this.config.financeiroBaseUrl, path, params, "A API Financeiro da Superlógica");
  }

  private request(base: string, path: string, params: QueryParams, service: string): Promise<unknown> {
    return getJson(
      `${base}${path}${buildQuery(params)}`,
      { app_token: this.config.appToken, access_token: this.config.accessToken },
      { service, timeoutMs: this.config.timeoutMs, fetchImpl: this.fetchImpl },
    );
  }
}
