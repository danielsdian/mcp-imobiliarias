/**
 * Clientes somente leitura do CRM Superlógica (Arbo Imóveis).
 *
 * São duas APIs separadas, cada uma com seu próprio token gerado em
 * CRM > Integrações > Integrações Personalizadas:
 * - "API Imóveis": imóveis (descrição completa, fotos), condomínios, proprietários.
 * - "API Leads": leads/clientes interessados.
 *
 * O token vai no header Authorization, sem prefixo, como na documentação oficial.
 */

import type { ArboConfig } from "./config.js";
import { ApiError, buildQuery, defaultFetch, type FetchLike, getJson, type QueryParams } from "@mcp-imobiliarias/core/http.js";

const SERVICE = "O CRM Arbo";

/** Monta o parâmetro `search` (JSON) que as APIs da Arbo esperam. Remove campos vazios. */
export function arboSearch(filters: Record<string, unknown>): string | undefined {
  const clean = Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== undefined && v !== null && v !== ""));
  return Object.keys(clean).length > 0 ? JSON.stringify(clean) : undefined;
}

function segment(id: string | number): string {
  const text = String(id).trim();
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(text)) throw new ApiError(`Identificador inválido: "${text}".`);
  return encodeURIComponent(text);
}

export class ArboImoveisClient {
  constructor(
    private readonly config: Pick<ArboConfig, "imoveisBaseUrl"> & { token: string; timeoutMs: number },
    private readonly fetchImpl: FetchLike = defaultFetch,
  ) {}

  private get(path: string, params: QueryParams = {}): Promise<unknown> {
    return getJson(
      `${this.config.imoveisBaseUrl}${path}${buildQuery(params)}`,
      { Authorization: this.config.token },
      { service: SERVICE, timeoutMs: this.config.timeoutMs, fetchImpl: this.fetchImpl },
    );
  }

  listarImoveis(params: { page?: number; perPage?: number; search?: string }) {
    return this.get("/imoveis", params);
  }
  imovel(id: string | number) {
    return this.get(`/imoveis/${segment(id)}`);
  }
  listarCondominios(params: { page?: number; perPage?: number; search?: string }) {
    return this.get("/condominios", params);
  }
  condominio(id: string | number) {
    return this.get(`/condominios/${segment(id)}`);
  }
  tiposImovel() {
    return this.get("/tiposimovel");
  }
  cidades() {
    return this.get("/cidades");
  }
  bairros(cidade?: string) {
    return cidade ? this.get(`/bairros/${encodeURIComponent(cidade)}`) : this.get("/bairros");
  }
  proprietario(propId: string | number) {
    return this.get(`/proprietarios/${segment(propId)}`);
  }
}

export class ArboLeadsClient {
  constructor(
    private readonly config: Pick<ArboConfig, "leadsBaseUrl"> & { token: string; timeoutMs: number },
    private readonly fetchImpl: FetchLike = defaultFetch,
  ) {}

  private get(path: string, params: QueryParams = {}): Promise<unknown> {
    return getJson(
      `${this.config.leadsBaseUrl}${path}${buildQuery(params)}`,
      { Authorization: this.config.token },
      { service: SERVICE, timeoutMs: this.config.timeoutMs, fetchImpl: this.fetchImpl },
    );
  }

  listarLeads(params: { page?: number; perPage?: number; search?: string }) {
    return this.get("/leads", params);
  }
  lead(id: string | number) {
    return this.get(`/leads/${segment(id)}`);
  }
}

interface Foto {
  url?: string;
  ordem?: number;
  principal?: boolean;
  sizes?: { medium?: string; small?: string };
}

/** Lista as URLs das fotos com a principal primeiro e depois pela ordem do CRM. */
export function fotoUrls(fotos: unknown, limit?: number): string[] {
  if (!Array.isArray(fotos)) return [];
  const sorted = [...(fotos as Foto[])].sort(
    (a, b) => Number(Boolean(b.principal)) - Number(Boolean(a.principal)) || (a.ordem ?? 0) - (b.ordem ?? 0),
  );
  const urls = sorted.map((f) => f.url ?? f.sizes?.medium ?? f.sizes?.small).filter((u): u is string => !!u);
  return limit === undefined ? urls : urls.slice(0, limit);
}

/**
 * Versão resumida de um imóvel do CRM para listagens: mantém identificação,
 * endereço, valores e descrição (encurtada), e troca o array de fotos por URLs.
 */
export function resumirImovel(imovel: Record<string, unknown>, maxDescricao = 400): Record<string, unknown> {
  const { fotos, descricao, ...rest } = imovel;
  const texto = typeof descricao === "string" ? descricao : undefined;
  const urls = fotoUrls(fotos);
  return {
    ...rest,
    descricao: texto && texto.length > maxDescricao ? `${texto.slice(0, maxDescricao)}… (use detalhar_imovel_crm)` : texto,
    total_fotos: urls.length,
    fotos: urls.slice(0, 3),
  };
}

/** Versão detalhada: descrição completa e todas as fotos como lista de URLs. */
export function detalharImovel(imovel: Record<string, unknown>): Record<string, unknown> {
  const { fotos, ...rest } = imovel;
  const urls = fotoUrls(fotos);
  return { ...rest, total_fotos: urls.length, fotos: urls };
}
