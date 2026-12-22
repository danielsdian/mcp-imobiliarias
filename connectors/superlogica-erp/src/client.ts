// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Cliente HTTP de LEITURA da API Superlógica Imobiliárias (ERP), propositalmente limitado a GET.
 *
 * Não existe método para POST/PUT/DELETE aqui: a escrita fica separada, em escrita/cliente.ts,
 * com rotas fixas, prévia, confirmação e auditoria. Cada rota de leitura precisa estar na lista
 * READ_ONLY_PATHS (API Imobiliárias) ou FINANCEIRO_PATHS (API Financeiro) para ser chamada.
 */

import {
  ApiError,
  buildQuery,
  defaultFetch,
  type FetchLike,
  getJson,
  type QueryParams,
  type RetryOptions,
} from "@mcp-imobiliarias/core/http.js";
import type { RitmoConfig, SuperlogicaConfig } from "./config.js";

export {
  ApiError as SuperlogicaApiError,
  buildQuery,
  type FetchLike,
  type QueryParams,
} from "@mcp-imobiliarias/core/http.js";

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

/**
 * Nova tentativa quando o Cloudflare/WAF da Superlógica barra uma rajada (HTTP 429 ou 403 dele).
 * O suporte (dez/2026) não informa um limite fixo; o Retry-After, quando vier, manda na espera.
 */
export const RETRY_SUPERLOGICA: RetryOptions = { tentativas: 3, esperaBaseMs: 500, esperaMaximaMs: 5_000 };

const dormir = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Limita as chamadas simultâneas e espaça o início de cada uma. A Superlógica recomenda de 5 a 10
 * requisições simultâneas, com 200 a 500 ms entre elas, nas rotinas em lote (paginação, relatórios,
 * resumos). Compartilhado por processo (ver limitadorDoProcesso), porque o limite é da licença.
 */
export class Limitador {
  private ativos = 0;
  private readonly fila: Array<() => void> = [];
  private proximoInicio = 0;

  constructor(
    private readonly ritmo: RitmoConfig,
    private readonly esperar: (ms: number) => Promise<void> = dormir,
    private readonly agora: () => number = Date.now,
  ) {}

  async executar<T>(fn: () => Promise<T>): Promise<T> {
    await this.vaga();
    try {
      const espera = this.reservarInicio();
      if (espera > 0) await this.esperar(espera);
      return await fn();
    } finally {
      this.liberar();
    }
  }

  private vaga(): Promise<void> {
    if (this.ativos < this.ritmo.concorrencia) {
      this.ativos++;
      return Promise.resolve();
    }
    return new Promise((resolve) =>
      this.fila.push(() => {
        this.ativos++;
        resolve();
      }),
    );
  }

  private liberar(): void {
    this.ativos--;
    this.fila.shift()?.();
  }

  /** Reserva o próximo horário de início e devolve quanto esperar até ele. */
  private reservarInicio(): number {
    const t = this.agora();
    const inicio = Math.max(t, this.proximoInicio);
    this.proximoInicio = inicio + this.ritmo.intervaloMs;
    return inicio - t;
  }
}

const limitadores = new Map<string, Limitador>();

/** Um limitador por ritmo no processo: as sessões do servidor remoto dividem o mesmo. */
export function limitadorDoProcesso(ritmo: RitmoConfig): Limitador {
  const chave = `${ritmo.concorrencia}|${ritmo.intervaloMs}`;
  let limitador = limitadores.get(chave);
  if (!limitador) {
    limitador = new Limitador(ritmo);
    limitadores.set(chave, limitador);
  }
  return limitador;
}

export interface OpcoesCliente {
  /** Troca o limitador do processo (testes). */
  limitador?: Limitador;
  /** Troca a espera real entre novas tentativas (testes). */
  esperar?: (ms: number) => Promise<void>;
}

export class SuperlogicaClient {
  private readonly limitador?: Limitador;

  constructor(
    private readonly config: SuperlogicaConfig & { timeoutMs: number },
    private readonly fetchImpl: FetchLike = defaultFetch,
    private readonly opcoes: OpcoesCliente = {},
  ) {
    this.limitador = opcoes.limitador ?? (config.ritmo ? limitadorDoProcesso(config.ritmo) : undefined);
  }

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
    const chamada = () =>
      getJson(
        `${base}${path}${buildQuery(params)}`,
        { app_token: this.config.appToken, access_token: this.config.accessToken },
        {
          service,
          timeoutMs: this.config.timeoutMs,
          fetchImpl: this.fetchImpl,
          retry: { ...RETRY_SUPERLOGICA, esperar: this.opcoes.esperar },
        },
      );
    return this.limitador ? this.limitador.executar(chamada) : chamada();
  }
}
