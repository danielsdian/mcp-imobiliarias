// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/** Esquemas, paginação e recortes comuns às ferramentas de leitura. */

import { z } from "zod";
import type { FinanceiroPath, QueryParams, ReadOnlyPath } from "../client.js";

export const id = (desc: string) => z.number().int().positive().describe(desc);
export const date = (desc: string) =>
  z
    .string()
    .regex(/^\d{2}\/\d{2}\/\d{4}$|^\d{4}-\d{2}-\d{2}$/, "Use DD/MM/AAAA ou AAAA-MM-DD")
    // Uma data em MM/DD (ex.: 11/30/2026) passaria pelo formato e viraria erro de SQL na API.
    .refine(dataValida, "Data inválida: use DD/MM/AAAA (dia antes do mês) ou AAAA-MM-DD")
    .describe(`${desc} DD/MM/AAAA ou AAAA-MM-DD.`);

/** Confere dia (1 a 31) e mês (1 a 12) de uma data DD/MM/AAAA ou AAAA-MM-DD. */
export function dataValida(value: string): boolean {
  const br = /^(\d{2})\/(\d{2})\/\d{4}$/.exec(value);
  const iso = /^\d{4}-(\d{2})-(\d{2})$/.exec(value);
  const [dia, mes] = br ? [Number(br[1]), Number(br[2])] : iso ? [Number(iso[2]), Number(iso[1])] : [0, 0];
  return dia >= 1 && dia <= 31 && mes >= 1 && mes <= 12;
}

/**
 * A API da Superlógica espera datas em MM/DD/AAAA (padrão americano).
 * As ferramentas aceitam DD/MM/AAAA (brasileiro) ou AAAA-MM-DD e convertem aqui.
 */
export function toSuperlogicaDate(value: unknown): string | undefined {
  if (typeof value !== "string" || value === "") return undefined;
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (iso) return `${iso[2]}/${iso[3]}/${iso[1]}`;
  const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  if (br) return `${br[2]}/${br[1]}/${br[3]}`;
  return value;
}

/** Paginação: padrão das APIs Superlógica, mas não descrita na spec v1.0.0. */
export const pagination = {
  pagina: z.number().int().positive().optional().describe("Página (desde 1)."),
  itensPorPagina: z.number().int().min(1).max(500).optional().describe("Itens por página."),
};

/**
 * Pede à API só as colunas principais de cada registro. Ligado por padrão: sem ele,
 * poucos contratos já passam do limite de tamanho da resposta.
 */
export const colunasPrincipais = {
  apenasColunasPrincipais: z.boolean().optional().describe("Só colunas principais (padrão: sim)."),
};
export const principais = (a: Record<string, unknown>) => (a.apenasColunasPrincipais === false ? 0 : 1);

/** 1 quando o usuário pediu os dados embutidos; 0 caso contrário (a API inclui tudo por padrão). */
export const flag = (v: unknown) => (v === true ? 1 : 0);

/**
 * A API Imobiliárias embrulha as listas em { status, session, data: [...] }; a Financeiro devolve a lista
 * direto. Aplica fn à lista nos dois formatos e devolve os outros sem mudança.
 */
export function naLista(data: unknown, fn: (lista: unknown[]) => unknown): unknown {
  if (Array.isArray(data)) return fn(data);
  if (data !== null && typeof data === "object" && Array.isArray((data as { data?: unknown }).data)) {
    const { session: _session, ...resto } = data as Record<string, unknown>;
    return { ...resto, data: fn((data as { data: unknown[] }).data) };
  }
  return data;
}

/**
 * Paginação feita aqui, para rotas que ignoram itensPorPagina e devolvem tudo de uma vez
 * (o extrato de um mês pode passar de 500 lançamentos).
 */
export function paginarLocalmente(data: unknown, args: Record<string, unknown>, padrao = 100): unknown {
  return naLista(data, (lista) => paginarLista(lista, args, padrao));
}

function paginarLista(data: unknown[], args: Record<string, unknown>, padrao: number) {
  const itensPorPagina = (args.itensPorPagina as number | undefined) ?? padrao;
  const pagina = (args.pagina as number | undefined) ?? 1;
  const inicio = (pagina - 1) * itensPorPagina;
  return {
    total: data.length,
    pagina,
    itensPorPagina,
    totalDePaginas: Math.max(1, Math.ceil(data.length / itensPorPagina)),
    itens: data.slice(inicio, inicio + itensPorPagina),
  };
}

const registro = z.record(z.string(), z.unknown());

/** Saída padrão da API Imobiliárias: { status, data: [...] } ou { itens: [...] } quando vem lista direta. */
export const SAIDA_IMOBILIARIA = {
  status: z.string().optional(),
  data: z.array(registro).optional(),
  itens: z.array(registro).optional(),
};

/** Saída padrão da API Financeiro (lista normalizada em itens). */
export const SAIDA_FINANCEIRO = {
  itens: z.array(registro),
};

export const PAGINACAO_LOCAL_FIELDS = {
  total: z.number(),
  pagina: z.number(),
  itensPorPagina: z.number(),
  totalDePaginas: z.number(),
  // Opcional: uma página vazia some da resposta (compact() tira listas vazias).
  itens: z.array(registro).optional(),
};

/**
 * Saída de paginarLocalmente(): a página no topo (API Financeiro, lista direta) ou em data (API
 * Imobiliárias, { status, data }). Tudo opcional no topo, porque a validação do SDK transforma
 * em erro qualquer resposta fora do esquema.
 */
export const SAIDA_PAGINADA_LOCAL = {
  status: z.union([z.string(), z.number()]).optional(),
  data: z.looseObject(PAGINACAO_LOCAL_FIELDS).optional(),
  total: z.number().optional(),
  pagina: z.number().optional(),
  itensPorPagina: z.number().optional(),
  totalDePaginas: z.number().optional(),
  itens: z.array(registro).optional(),
};

/**
 * Saída das listagens da API Imobiliárias: { status, data } repassado como veio, sem total de registros.
 * data some quando a página vem vazia (compact() tira listas vazias). O texto diz que campos costumam vir,
 * sem fixá-los no esquema: a Superlógica não documenta todos e o SDK recusa resposta fora do esquema.
 */
export const saidaImobiliaria = (campos: string) => ({ data: z.array(registro).optional().describe(campos) });

/** Lista da API ({ data: [...] }) ou página feita no conector ({ data: { total, ..., itens } }). */
export const saidaImobiliariaOuPaginada = (campos: string) => ({
  data: z
    .union([z.array(registro), z.looseObject(PAGINACAO_LOCAL_FIELDS)])
    .optional()
    .describe(campos),
});

/** Saída das listagens da API Financeiro: a lista direta vira { itens } (núcleo), sem total de registros. */
export const saidaFinanceiro = (campos: string) => ({ itens: z.array(registro).optional().describe(campos) });

/** Ferramenta da Superlógica: mapeia 1:1 para uma rota GET. */
export type SuperlogicaToolSpec = {
  name: string;
  title: string;
  description: string;
  inputShape: z.ZodRawShape;
  outputShape?: z.ZodRawShape;
  /** Converte os argumentos validados nos parâmetros de query da API. */
  toQuery?: (args: Record<string, unknown>) => QueryParams;
  /** Pós-processamento da resposta (ex.: paginação local quando a API ignora itensPorPagina). */
  transform?: (data: unknown, args: Record<string, unknown>) => unknown;
  /** Escolhe entre rotas fixas conforme os argumentos (ex.: histórico, fornecedores ou orçamentos). */
  pathFor?: (args: Record<string, unknown>) => ReadOnlyPath | FinanceiroPath;
} & ({ api?: "imobiliaria"; path: ReadOnlyPath } | { api: "financeiro"; path: FinanceiroPath });

/**
 * Oculta campos que identificam terceiros pelo nome (ex.: nome_proprietariocredito_imod) em
 * respostas onde o ID basta para cruzar com listar_pessoas.
 */
export function ocultarCampos(data: unknown, padrao: RegExp): unknown {
  if (Array.isArray(data)) return data.map((item) => ocultarCampos(item, padrao));
  if (data !== null && typeof data === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(data as Record<string, unknown>)) {
      out[k] =
        padrao.test(k) && v !== null && v !== "" && typeof v !== "object" ? "[OCULTO]" : ocultarCampos(v, padrao);
    }
    return out;
  }
  return data;
}

/** Mantém só os campos pedidos de cada item de uma lista (outros formatos passam sem mudança). */
export function selecionarCampos(data: unknown, campos: readonly string[]): unknown {
  return naLista(data, (lista) =>
    lista.map((item) => {
      if (item === null || typeof item !== "object") return item;
      const out: Record<string, unknown> = {};
      for (const campo of campos) {
        if (campo in (item as Record<string, unknown>)) out[campo] = (item as Record<string, unknown>)[campo];
      }
      return out;
    }),
  );
}

/** Filtra a lista pelo valor de um campo (rotas que ignoram o filtro de ID). */
export function filtrarPor(data: unknown, campo: string, valor: unknown): unknown {
  if (valor === undefined) return data;
  return naLista(data, (lista) =>
    lista.filter(
      (item) =>
        item !== null && typeof item === "object" && String((item as Record<string, unknown>)[campo]) === String(valor),
    ),
  );
}

/**
 * Remove (não só oculta) campos cujo nome casa com o padrão, em qualquer nível: tokens de pagamento,
 * cartão, Pix e o XML da nota fiscal não têm uso para o Claude e ocupam muito espaço.
 */
export function removerCampos(data: unknown, padrao: RegExp): unknown {
  if (Array.isArray(data)) return data.map((item) => removerCampos(item, padrao));
  if (data !== null && typeof data === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(data as Record<string, unknown>)) {
      if (!padrao.test(k)) out[k] = removerCampos(v, padrao);
    }
    return out;
  }
  return data;
}

/** Colunas principais por padrão; completo=true traz tudo (menos o que for removido antes). */
export const recortar = (campos: readonly string[]) => (data: unknown, a: Record<string, unknown>) =>
  a.completo === true ? data : selecionarCampos(data, campos);

export const completo = {
  completo: z.boolean().optional().describe("Todos os campos (padrão: só os principais)."),
};

/** Paginação que a API Financeiro respeita (conferida com a API real). */
export const paginacaoFinanceiro = {
  pagina: z.number().int().positive().optional().describe("Página (desde 1)."),
  itensPorPagina: z.number().int().min(1).max(200).optional().describe("Itens por página (padrão: 50)."),
};
/** Campos e paginação das listagens do Financeiro. */
export const listagemFinanceiro = { ...completo, ...paginacaoFinanceiro };
/** Filtro por clientes do Financeiro (sacados). */
export const clientesSacados = z.array(z.number().int().positive()).max(50).optional().describe("IDs id_sacado_sac.");
/**
 * Sem "pagina", a API Financeiro ignora itensPorPagina e devolve a lista inteira (que passa do limite
 * da resposta). Por isso a página vai sempre: padrão 1, com 50 itens.
 */
export const paginaQuery = (a: Record<string, unknown>) => ({
  pagina: (a.pagina as number | undefined) ?? 1,
  itensPorPagina: (a.itensPorPagina as number | undefined) ?? 50,
});

/** Status aceitos como texto: a API só documenta exemplos (pendentes, liquidadas...). */
export const statusTexto = (desc: string) =>
  z
    .string()
    .regex(/^[a-z_]{3,30}$/, "Use uma palavra em minúsculas, como pendentes")
    .optional()
    .describe(desc);

/** id e pesquisa com a página do Financeiro (fornecedores e clientes). */
export const idPesquisaQuery = (a: Record<string, unknown>) => ({
  id: a.id as number | undefined,
  pesquisa: a.pesquisa as string | undefined,
  ...paginaQuery(a),
});

/** pagina e itensPorPagina como vieram, para a API Imobiliárias. */
export const paginaImobiliaria = (a: Record<string, unknown>) => ({
  pagina: a.pagina as number | undefined,
  itensPorPagina: a.itensPorPagina as number | undefined,
});
