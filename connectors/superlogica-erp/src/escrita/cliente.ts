// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Cliente de ESCRITA da API Superlógica Imobiliárias. É o único lugar do projeto que envia
 * algo diferente de GET, e só para as combinações (método, rota) de ROTAS_ESCRITA.
 * Não há DELETE, e não há rota genérica: a rota vem sempre do código, nunca do modelo.
 * Só é instanciado quando SUPERLOGICA_ESCRITA está ligada.
 */

import { ApiError, bloqueioDeInfraestrutura, defaultFetch, type FetchLike } from "@mcp-imobiliarias/core/http.js";
import { CATALOGO } from "./catalogo.js";

export type MetodoEscrita = "POST" | "PUT";
export interface RotaEscrita {
  metodo: MetodoEscrita;
  rota: string;
}

/**
 * Pares (método, rota) permitidos: os das operações básicas e os do catálogo, todos da especificação
 * do SwaggerHub v1.0.0. A spec tem DELETE em vários módulos, mas o conector não usa nenhum (exige
 * decisão do mantenedor) e nenhuma rota vem do modelo.
 */
export const ROTAS_ESCRITA: readonly RotaEscrita[] = [
  { metodo: "POST", rota: "/contratos/historico" },
  { metodo: "POST", rota: "/manutencoes" },
  { metodo: "PUT", rota: "/manutencoes" },
  ...CATALOGO.map((o) => ({ metodo: o.metodo, rota: o.rota })).filter(
    (r) => !(r.metodo === "PUT" && r.rota === "/manutencoes"),
  ),
];

export type ValorEscrita = string | number;
export type CorpoEscrita = Record<string, ValorEscrita | Array<Record<string, ValorEscrita>>>;

export interface EscritaClientConfig {
  baseUrl: string;
  appToken: string;
  accessToken: string;
  timeoutMs: number;
}

export function rotaPermitida(metodo: string, rota: string): boolean {
  return ROTAS_ESCRITA.some((r) => r.metodo === metodo && r.rota === rota);
}

export class SuperlogicaEscritaClient {
  constructor(
    private readonly config: EscritaClientConfig,
    private readonly fetchImpl: FetchLike = defaultFetch,
  ) {}

  /** Envia o corpo em JSON (formato da especificação). Não segue redirecionamentos. */
  async enviar(metodo: MetodoEscrita, rota: string, corpo: CorpoEscrita): Promise<unknown> {
    if (!rotaPermitida(metodo, rota)) throw new ApiError(`Escrita não permitida: ${metodo} ${rota}`);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.config.baseUrl}${rota}`, {
        method: metodo,
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          app_token: this.config.appToken,
          access_token: this.config.accessToken,
        },
        body: JSON.stringify(corpo),
        redirect: "error",
        signal: controller.signal,
      });
    } catch (err) {
      if (controller.signal.aborted) {
        // Sem resposta, não dá para saber se a gravação aconteceu: o usuário precisa conferir.
        throw new ApiError(
          `A Superlógica não respondeu em ${this.config.timeoutMs} ms. A gravação pode ou não ter acontecido: confira no ERP antes de tentar de novo.`,
        );
      }
      throw new ApiError(`Falha de rede ao gravar na Superlógica: ${(err as Error).message}`);
    } finally {
      clearTimeout(timer);
    }

    const texto = await response.text();
    if (!response.ok) {
      // Sem nova tentativa automática: um POST repetido poderia gravar duas vezes.
      const dica = bloqueioDeInfraestrutura(response, texto)
        ? " Limite de requisições em rajada: aguarde alguns segundos e confira no ERP se a gravação aconteceu antes de repetir."
        : response.status === 401 || response.status === 403
          ? " Verifique o token de escrita e as permissões do usuário."
          : "";
      throw new ApiError(
        `A Superlógica recusou a gravação: HTTP ${response.status}.${dica} Detalhe: ${texto.slice(0, 300)}`,
        response.status,
      );
    }
    if (texto.trim() === "") return { status: response.status };
    try {
      return JSON.parse(texto);
    } catch {
      return { status: response.status, resposta: texto.slice(0, 300) };
    }
  }
}
