// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Definição das ferramentas MCP de leitura (as de escrita ficam em escrita/). Mapeiam 1:1 para
 * rotas GET da API Superlógica Imobiliárias ou da API Financeiro (mesmos tokens).
 */

import { z } from "zod";
import type { ToolDefinition } from "@mcp-imobiliarias/core/tool.js";
import type { FinanceiroPath, QueryParams, ReadOnlyPath, SuperlogicaClient } from "./client.js";

const id = (desc: string) => z.number().int().positive().describe(desc);
const date = (desc: string) =>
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
const pagination = {
  pagina: z
    .number()
    .int()
    .positive()
    .optional()
    .describe("Página (desde 1)."),
  itensPorPagina: z
    .number()
    .int()
    .min(1)
    .max(500)
    .optional()
    .describe("Itens por página."),
};

/**
 * Pede à API só as colunas principais de cada registro. Ligado por padrão: sem ele,
 * poucos contratos já passam do limite de tamanho da resposta.
 */
const colunasPrincipais = {
  apenasColunasPrincipais: z
    .boolean()
    .optional()
    .describe("Só colunas principais (padrão: sim)."),
};
const principais = (a: Record<string, unknown>) => (a.apenasColunasPrincipais === false ? 0 : 1);

/** 1 quando o usuário pediu os dados embutidos; 0 caso contrário (a API inclui tudo por padrão). */
const flag = (v: unknown) => (v === true ? 1 : 0);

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

/** Ferramenta da Superlógica: mapeia 1:1 para uma rota GET. */
export type SuperlogicaToolSpec = {
  name: string;
  title: string;
  description: string;
  inputShape: z.ZodRawShape;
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
      out[k] = padrao.test(k) && v !== null && v !== "" && typeof v !== "object" ? "[OCULTO]" : ocultarCampos(v, padrao);
    }
    return out;
  }
  return data;
}

/** Rotas de cadastro de pessoas: mesmos filtros (ID, busca textual e paginação). */
type PessoaPath = "/pessoas" | "/proprietarios" | "/locatarios" | "/fiadores" | "/corretores";

/** Campos de pessoa devolvidos por padrão: cada cadastro completo tem cerca de 7 KB. */
export const CAMPOS_PRINCIPAIS_PESSOA = [
  "id_pessoa_pes",
  "st_nome_pes",
  "st_fantasia_pes",
  "st_telefone_pes",
  "st_celular_pes",
  "st_email_pes",
  "st_cpf_pes",
  "st_cnpj_pes",
  "st_cidade_pes",
  "st_estado_pes",
];

/** Mantém só os campos pedidos de cada item de uma lista (outros formatos passam sem mudança). */
export function selecionarCampos(data: unknown, campos: readonly string[]): unknown {
  return naLista(data, (lista) => lista.map((item) => {
    if (item === null || typeof item !== "object") return item;
    const out: Record<string, unknown> = {};
    for (const campo of campos) {
      if (campo in (item as Record<string, unknown>)) out[campo] = (item as Record<string, unknown>)[campo];
    }
    return out;
  }));
}

/** Filtra a lista pelo valor de um campo (rotas que ignoram o filtro de ID). */
export function filtrarPor(data: unknown, campo: string, valor: unknown): unknown {
  if (valor === undefined) return data;
  return naLista(data, (lista) =>
    lista.filter((item) => item !== null && typeof item === "object" && String((item as Record<string, unknown>)[campo]) === String(valor)),
  );
}

/** Campos de manutenção devolvidos por padrão (o resto é endereço completo, cartório e HTML). */
export const CAMPOS_PRINCIPAIS_MANUTENCAO = [
  "id_manutencao_man",
  "st_identificador_man",
  "id_imovel_imo",
  "st_identificador_imo",
  "st_endereco_imo",
  "st_numero_imo",
  "st_complemento_imo",
  "st_bairro_imo",
  "id_contrato_con",
  "id_proprietario_imo",
  "id_locatario_imo",
  "st_descricao_man",
  "st_categoria",
  "fl_prioridade_man",
  "fl_situacao_man",
  "fl_desativada_man",
  "dt_criacao_man",
  "dt_atualizacao_man",
  "nm_arquivos",
];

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

/** Campos de pagamento que nunca saem nas cobranças do financeiro, nem com completo=true. */
const CAMPOS_DE_PAGAMENTO = /token|cartao|publickey|privatekey|pix|qrcode/i;

/** Colunas principais de uma cobrança do financeiro (cada uma tem 182 campos e cerca de 6,5 KB). */
export const CAMPOS_PRINCIPAIS_COBRANCA_FINANCEIRO = [
  "id_recebimento_recb",
  "id_sacado_sac",
  "st_nome_sac",
  "st_cgc_sac",
  "dt_vencimento_recb",
  "dt_liquidacao_recb",
  "dt_recebimento_recb",
  "dt_previsaocredito_recb",
  "vl_emitido_recb",
  "vl_total_recb",
  "vl_valorcreditado_calc",
  "fl_status_recb",
  "st_label_recb",
  "id_forma_pag",
  "id_conta_cb",
  "st_descricao_cb",
  "link_2via",
];

/** Colunas principais de uma conta a pagar (/despesas do financeiro). */
export const CAMPOS_PRINCIPAIS_CONTA_A_PAGAR = [
  "id_contabanco_mov",
  "id_favorecido_fav",
  "fornecedor_formatado",
  "dt_vencimento_mov",
  "dt_liquidacao_mov",
  "vl_valor_mov",
  "fl_status_mov",
  "st_historico_mov",
  "st_label_mov",
  "st_forma_pag",
  "id_conta_cb",
  "fl_periodicidade_mov",
  "nm_recbpendente_mov",
];

export const CAMPOS_PRINCIPAIS_FORNECEDOR = [
  "id_favorecido_fav",
  "st_nome_fav",
  "st_fantasia_fav",
  "st_cnpj_fav",
  "st_cidade_fav",
  "st_telefone_fav",
  "st_email_fav",
  "fl_inativo_fav",
  "id_forma_pag",
];

/** Clientes do financeiro (sacados). Telefone e e-mail ficam visíveis, como nas pessoas do ERP. */
export const CAMPOS_PRINCIPAIS_CLIENTE = [
  "id_sacado_sac",
  "st_nome_sac",
  "st_nomeref_sac",
  "st_cgc_sac",
  "st_telefone_sac",
  "st_email_sac",
  "st_diavencimento_sac",
  "st_nomestatus_sac",
  "st_cidade_sac",
];

export const CAMPOS_PRINCIPAIS_NOTA_FISCAL = [
  "id_nota_not",
  "nm_nfse_not",
  "st_numero_not",
  "dt_emissao_not",
  "vl_valor_not",
  "vl_totalservicos_not",
  "fl_status_not",
  "st_urlnfse_not",
  "id_recebimento_recb",
  "id_sacado_sac",
  "st_nome_sac",
];

export const CAMPOS_PRINCIPAIS_COMPOSICAO = [
  "id_composicao_comp",
  "id_sacado_sac",
  "st_nome_sac",
  "st_descricao_prd",
  "st_valor_comp",
  "st_mesano_comp",
  "dt_vencimentocalculado_comp",
  "fl_status_comp",
];

/** Colunas principais por padrão; completo=true traz tudo (menos o que for removido antes). */
const recortar = (campos: readonly string[]) => (data: unknown, a: Record<string, unknown>) =>
  a.completo === true ? data : selecionarCampos(data, campos);

const completo = {
  completo: z.boolean().optional().describe("Todos os campos (padrão: só os principais)."),
};

/** Paginação que a API Financeiro respeita (conferida com a API real). */
const paginacaoFinanceiro = {
  pagina: z.number().int().positive().optional().describe("Página (desde 1)."),
  itensPorPagina: z.number().int().min(1).max(200).optional().describe("Itens por página (padrão: 50)."),
};
/**
 * Sem "pagina", a API Financeiro ignora itensPorPagina e devolve a lista inteira (que passa do limite
 * da resposta). Por isso a página vai sempre: padrão 1, com 50 itens.
 */
const paginaQuery = (a: Record<string, unknown>) => ({
  pagina: (a.pagina as number | undefined) ?? 1,
  itensPorPagina: (a.itensPorPagina as number | undefined) ?? 50,
});

/** Status aceitos como texto: a API só documenta exemplos (pendentes, liquidadas...). */
const statusTexto = (desc: string) =>
  z
    .string()
    .regex(/^[a-z_]{3,30}$/, "Use uma palavra em minúsculas, como pendentes")
    .optional()
    .describe(desc);

/** Inadimplentes: colunas principais do cliente e de cada cobrança em aberto (campo recebimento). */
function recortarInadimplentes(data: unknown, a: Record<string, unknown>): unknown {
  const semPagamento = removerCampos(data, CAMPOS_DE_PAGAMENTO);
  if (a.completo === true) return semPagamento;
  return naLista(semPagamento, (lista) =>
    lista.map((item) => {
      if (item === null || typeof item !== "object") return item;
      const cliente = (selecionarCampos([item], CAMPOS_PRINCIPAIS_CLIENTE) as Record<string, unknown>[])[0];
      const recebimento = (item as Record<string, unknown>).recebimento;
      return Array.isArray(recebimento)
        ? { ...cliente, recebimento: selecionarCampos(recebimento, CAMPOS_PRINCIPAIS_COBRANCA_FINANCEIRO) }
        : cliente;
    }),
  );
}

const CLIENTES_POR_SITUACAO: SuperlogicaToolSpec = {
  name: "listar_clientes_por_situacao",
  title: "Listar clientes inadimplentes ou em dia numa data",
  description:
    "Clientes do financeiro inadimplentes (com as cobranças em aberto) ou em dia numa data (padrão: hoje). " +
    "CPF/CNPJ e RG mascarados.",
  api: "financeiro",
  path: "/clientes/inadimplencia",
  pathFor: (a) => (a.situacao === "adimplentes" ? "/clientes/adimplentes" : "/clientes/inadimplencia"),
  inputShape: {
    situacao: z.enum(["inadimplentes", "adimplentes"]).describe("Inadimplentes ou em dia."),
    posicaoEm: date("Data de referência.").optional(),
    clientes: z.array(z.number().int().positive()).max(50).optional().describe("IDs id_sacado_sac."),
    ...completo,
    ...paginacaoFinanceiro,
  },
  toQuery: (a) => ({
    posicaoEm: toSuperlogicaDate(a.posicaoEm),
    ...(a.situacao === "adimplentes"
      ? { ids: (a.clientes as number[] | undefined)?.join(",") }
      : { CLIENTES: a.clientes as number[] | undefined }),
    ...paginaQuery(a),
  }),
  transform: (data, a) =>
    a.situacao === "adimplentes" ? recortar(CAMPOS_PRINCIPAIS_CLIENTE)(data, a) : recortarInadimplentes(data, a),
};

/** Rota de cada papel no cadastro de pessoas. */
const ROTA_PAPEL: Record<string, PessoaPath> = {
  todos: "/pessoas",
  proprietarios: "/proprietarios",
  inquilinos: "/locatarios",
  fiadores: "/fiadores",
  corretores: "/corretores",
};

const PESSOAS: SuperlogicaToolSpec = {
  name: "listar_pessoas",
  title: "Listar pessoas do cadastro",
  description:
    "Cadastro de pessoas do ERP (todas, ou só proprietários, inquilinos, fiadores ou corretores) com telefones e " +
    "e-mail. Busque por nome com pesquisa ou traga uma pelo id (id_pessoa_pes). CPF/CNPJ, RG e dados bancários mascarados.",
  path: "/pessoas",
  pathFor: (a) => ROTA_PAPEL[(a.papel as string | undefined) ?? "todos"] ?? "/pessoas",
  inputShape: {
    papel: z.enum(["todos", "proprietarios", "inquilinos", "fiadores", "corretores"]).optional().describe("Padrão: todos."),
    id: id("id_pessoa_pes.").optional(),
    pesquisa: z.string().min(1).max(200).optional().describe("Nome, e-mail ou telefone."),
    ...completo,
    ...pagination,
  },
  toQuery: (a) => ({
    id: a.id as number | undefined,
    pesquisa: a.pesquisa as string | undefined,
    pagina: a.pagina as number | undefined,
    itensPorPagina: a.itensPorPagina as number | undefined,
  }),
  transform: (data, a) => (a.completo === true ? data : selecionarCampos(data, CAMPOS_PRINCIPAIS_PESSOA)),
};

export const SUPERLOGICA_TOOLS: SuperlogicaToolSpec[] = [
  {
    name: "listar_contratos",
    title: "Listar contratos de locação",
    description: "Contratos de locação, por status, imóvel, inquilinos ou proprietários. Os dados de pessoas e imóveis vêm só se pedidos (dobram o tamanho). Cabem uns 10 contratos por resposta: filtre e pagine.",
    path: "/contratos",
    inputShape: {
      id: id("ID do contrato.").optional(),
      status: z
        .enum(["ativos", "finalizados", "todos", "pendentes", "andamento"])
        .optional()
        .describe("Padrão: todos."),
      incluirProprietarios: z.boolean().optional().describe("Incluir proprietários e beneficiários."),
      incluirInquilinos: z.boolean().optional().describe("Incluir inquilinos."),
      incluirImoveis: z.boolean().optional().describe("Incluir imóveis e encargos."),
      inquilinos: z.array(z.number().int().positive()).optional().describe("IDs de inquilinos."),
      proprietarios: z.array(z.number().int().positive()).optional().describe("IDs de proprietários."),
      imoveis: z.array(z.number().int().positive()).optional().describe("IDs de imóveis."),
      ...pagination,
    },
    toQuery: (a) => ({
      id: a.id as number | undefined,
      comStatus: a.status as string | undefined,
      comDadosDosProprietarios: flag(a.incluirProprietarios),
      comDadosDosInquilinos: flag(a.incluirInquilinos),
      comDadosDosImoveis: flag(a.incluirImoveis),
      INQUILINOS: (a.inquilinos as number[] | undefined)?.join(","),
      PROPRIETARIOS: (a.proprietarios as number[] | undefined)?.join(","),
      idImoveis: a.imoveis as number[] | undefined,
      pagina: a.pagina as number | undefined,
      itensPorPagina: a.itensPorPagina as number | undefined,
    }),
  },
  {
    name: "historico_contrato",
    title: "Histórico de um contrato",
    description: "Histórico de eventos de um contrato (reajustes, observações, alterações).",
    path: "/contratos/historico",
    inputShape: { id: id("ID do contrato.") },
  },
  {
    name: "listar_imoveis",
    title: "Listar imóveis",
    description: "Imóveis, por busca (endereço ou código), proprietários ou status. O código do imóvel (ex.: AP0038) é st_identificador_imo.",
    path: "/imoveis",
    inputShape: {
      id: id("ID do imóvel.").optional(),
      pesquisa: z.string().min(1).max(200).optional().describe("Endereço ou código."),
      proprietarios: z.array(z.number().int().positive()).optional().describe("IDs de proprietários."),
      status: z.enum(["ativos", "inativos", "todos"]).optional().describe("Status do imóvel."),
      ...pagination,
    },
    toQuery: (a) => ({
      id: a.id as number | undefined,
      pesquisa: a.pesquisa as string | undefined,
      PROPRIETARIOS: (a.proprietarios as number[] | undefined)?.join(","),
      comStatus: a.status as string | undefined,
      pagina: a.pagina as number | undefined,
      itensPorPagina: a.itensPorPagina as number | undefined,
    }),
  },
  {
    name: "listar_cidades_bairros",
    title: "Listar cidades ou bairros",
    description: "Cidades ou bairros que têm imóveis cadastrados.",
    path: "/imoveis/cidades",
    pathFor: (a) => (a.tipo === "bairros" ? "/imoveis/bairros" : "/imoveis/cidades"),
    inputShape: { tipo: z.enum(["cidades", "bairros"]).describe("O que listar.") },
    toQuery: () => ({}),
  },
  {
    name: "listar_encargos_imovel",
    title: "Listar encargos de um imóvel",
    description: "Encargos configurados num imóvel (IPTU, condomínio, seguros etc.).",
    path: "/imoveis/encargos",
    inputShape: { idImovel: id("ID do imóvel.") },
    toQuery: (a) => ({ id_imovel_imo: a.idImovel as number }),
  },
  {
    name: "listar_lancamentos_iptu",
    title: "Listar lançamentos de IPTU",
    description: "Lançamentos de IPTU da imobiliária.",
    path: "/imoveis/lancamentosiptu",
    inputShape: { ...pagination },
  },
  {
    name: "listar_manutencoes",
    title: "Listar manutenções",
    description: "Chamados de manutenção, por imóvel, contrato, ID ou status, paginados no conector (20 por página). completo=true traz todos os campos.",
    path: "/manutencoes",
    inputShape: {
      id: id("ID da manutenção.").optional(),
      idImovel: id("ID do imóvel.").optional(),
      idContrato: id("ID do contrato.").optional(),
      status: z.string().min(1).max(50).optional().describe("Status da manutenção."),
      completo: z.boolean().optional().describe("Todos os campos (padrão: só os principais)."),
      pagina: z.number().int().positive().optional().describe("Página (desde 1)."),
      itensPorPagina: z.number().int().min(1).max(100).optional().describe("Itens por página (padrão: 20)."),
    },
    // Sempre a primeira página da API, com o máximo de itens: a paginação é feita no conector.
    toQuery: (a) => ({
      id: a.id as number | undefined,
      id_imovel_imo: a.idImovel as number | undefined,
      id_contrato_con: a.idContrato as number | undefined,
      comStatus: a.status as string | undefined,
      pagina: 1,
      itensPorPagina: 500,
    }),
    transform: (data, a) => {
      let out = filtrarPor(data, "id_manutencao_man", a.id);
      out = filtrarPor(out, "id_imovel_imo", a.idImovel);
      out = filtrarPor(out, "id_contrato_con", a.idContrato);
      if (a.completo !== true) out = selecionarCampos(out, CAMPOS_PRINCIPAIS_MANUTENCAO);
      return paginarLocalmente(out, a, 20);
    },
  },
  {
    name: "listar_vistorias",
    title: "Listar vistorias",
    description: "Vistorias de entrada, saída ou periódicas, por imóvel ou contrato.",
    path: "/vistorias",
    inputShape: {
      id: id("ID da vistoria.").optional(),
      idImovel: id("ID do imóvel.").optional(),
      idContrato: id("ID do contrato.").optional(),
      tipo: z.enum(["entrada", "saida", "periodica"]).optional().describe("Tipo de vistoria."),
      ...pagination,
    },
    toQuery: (a) => ({
      id: a.id as number | undefined,
      id_imovel_imo: a.idImovel as number | undefined,
      id_contrato_con: a.idContrato as number | undefined,
      fl_tipo_vis: a.tipo as string | undefined,
      pagina: a.pagina as number | undefined,
      itensPorPagina: a.itensPorPagina as number | undefined,
    }),
  },
  {
    name: "detalhar_manutencao",
    title: "Detalhes de manutenções",
    description: "Histórico, fornecedores ou orçamentos das manutenções; informe idManutencao para uma só.",
    path: "/manutencoes/historico",
    inputShape: {
      dado: z.enum(["historico", "fornecedores", "orcamentos"]).describe("O que consultar."),
      idManutencao: id("ID da manutenção.").optional(),
      ...pagination,
    },
    pathFor: (a) =>
      a.dado === "fornecedores" ? "/manutencoes/fornecedores" : a.dado === "orcamentos" ? "/manutencoes/orcamentos" : "/manutencoes/historico",
    toQuery: (a) => ({ id: a.idManutencao as number | undefined }),
    transform: (data, a) => paginarLocalmente(filtrarPor(data, "id_manutencao_man", a.idManutencao), a, 50),
  },
  {
    name: "detalhar_vistoria",
    title: "Detalhes de vistorias",
    description: "Histórico ou modelos de vistoria; informe idVistoria para uma só (se a API ignorar, vêm todas).",
    path: "/vistorias/historico",
    inputShape: {
      dado: z.enum(["historico", "modelos"]).describe("O que consultar."),
      idVistoria: id("ID da vistoria.").optional(),
      ...pagination,
    },
    pathFor: (a) => (a.dado === "modelos" ? "/vistorias/modelos" : "/vistorias/historico"),
    toQuery: (a) => ({
      id: a.idVistoria as number | undefined,
      pagina: a.pagina as number | undefined,
      itensPorPagina: a.itensPorPagina as number | undefined,
    }),
  },
  {
    name: "listar_despesas_contrato",
    title: "Listar despesas de contrato",
    description: "Despesas lançadas em contratos, por contrato e período.",
    path: "/despesas",
    inputShape: {
      id: id("ID da despesa.").optional(),
      idContrato: id("ID do contrato.").optional(),
      dataInicio: date("Início.").optional(),
      dataFim: date("Fim.").optional(),
      ...pagination,
    },
    toQuery: (a) => ({
      id: a.id as number | undefined,
      id_contrato_con: a.idContrato as number | undefined,
      dtInicio: toSuperlogicaDate(a.dataInicio),
      dtFim: toSuperlogicaDate(a.dataFim),
      pagina: a.pagina as number | undefined,
      itensPorPagina: a.itensPorPagina as number | undefined,
    }),
  },
  {
    name: "listar_despesas_imoveis_vagos",
    title: "Listar despesas de imóveis vagos",
    description: "Despesas de imóveis desocupados, por imóvel e período. detalhado=true usa a listagem com mais campos.",
    path: "/imoveisdespesa",
    pathFor: (a) => (a.detalhado === true ? "/imoveisdespesa/listar" : "/imoveisdespesa"),
    inputShape: {
      id: id("ID da despesa (ignorado com detalhado).").optional(),
      idImovel: id("ID do imóvel.").optional(),
      dataInicio: date("Início.").optional(),
      dataFim: date("Fim.").optional(),
      detalhado: z.boolean().optional().describe("Mais campos por lançamento."),
      ...pagination,
    },
    transform: (data) => ocultarCampos(data, /^nome_proprietario(credito|debito)/),
    toQuery: (a) => ({
      id: a.detalhado === true ? undefined : (a.id as number | undefined),
      id_imovel_imo: a.idImovel as number | undefined,
      dtInicio: toSuperlogicaDate(a.dataInicio),
      dtFim: toSuperlogicaDate(a.dataFim),
      pagina: a.pagina as number | undefined,
      itensPorPagina: a.itensPorPagina as number | undefined,
    }),
  },
  {
    name: "listar_cobrancas",
    title: "Listar cobranças (boletos) de aluguel",
    description: "Boletos de aluguel aos inquilinos, por status e vencimento. Para atrasos consolidados, prefira listar_inadimplencia. Cada um traz a composição: use itensPorPagina pequeno (ex.: 10).",
    path: "/cobrancas",
    inputShape: {
      status: z
        .enum(["pendentes", "liquidadas", "canceladas", "todos"])
        .optional()
        .describe("Padrão: pendentes."),
      dataInicio: date("Vencimento de.").optional(),
      dataFim: date("Vencimento até.").optional(),
      idContrato: id("ID do contrato.").optional(),
      idCliente: id("id_sacado_sac: todas as cobranças dele.").optional(),
      ...colunasPrincipais,
      ...pagination,
    },
    toQuery: (a) => ({
      status: a.status as string | undefined,
      dtInicio: toSuperlogicaDate(a.dataInicio),
      dtFim: toSuperlogicaDate(a.dataFim),
      idLabel: a.idContrato as number | undefined,
      todasDoClienteComId: a.idCliente as number | undefined,
      apenasColunasPrincipais: principais(a),
      pagina: a.pagina as number | undefined,
      itensPorPagina: a.itensPorPagina as number | undefined,
    }),
  },
  PESSOAS,
  {
    name: "listar_repasses",
    title: "Listar repasses aos proprietários",
    description: "Lançamentos de repasse aos proprietários (aluguel, descontos, créditos). id_repasse_rep preenchido = já repassado; fl_status_imod 0 pendente, 2 faturado. Proprietários vêm por ID (use listar_pessoas).",
    path: "/imoveisdespesa",
    inputShape: {
      apenasNaoRepassados: z.boolean().optional().describe("Só os ainda não repassados."),
      status: z.enum(["pendentes", "faturados", "ativos"]).optional().describe("Status."),
      semBoleto: z.boolean().optional().describe("Só sem boleto emitido."),
      idImovel: id("ID do imóvel.").optional(),
      idContrato: id("ID do contrato.").optional(),
      idImovelSemContrato: id("Imóvel sem contrato ativo.").optional(),
      idLancamento: id("ID do lançamento.").optional(),
      proprietariosSemContrato: z
        .array(z.number().int().positive())
        .max(50)
        .optional()
        .describe("Proprietários de imóveis sem contrato."),
      dataInicio: date("Início (efeito não confirmado).").optional(),
      dataFim: date("Fim (efeito não confirmado).").optional(),
      pagina: z.number().int().positive().optional().describe("Página (desde 1)."),
      itensPorPagina: z.number().int().min(1).max(100).optional().describe("Itens por página."),
    },
    toQuery: (a) => ({
      apenasNaoRepassadas: a.apenasNaoRepassados === true ? 1 : undefined,
      status: a.status as string | undefined,
      SOMENTE_SEM_BOLETO: a.semBoleto === true ? 1 : undefined,
      ID_IMOVEL_IMO: a.idImovel as number | undefined,
      ID_CONTRATO_CON: a.idContrato as number | undefined,
      ID_IMOVEL_SEM_CONTRATO: a.idImovelSemContrato as number | undefined,
      idLancamento: a.idLancamento as number | undefined,
      IDS_PROPRIETARIOS_SEM_CONTRATO: (a.proprietariosSemContrato as number[] | undefined)?.join(","),
      dtInicio: toSuperlogicaDate(a.dataInicio),
      dtFim: toSuperlogicaDate(a.dataFim),
      pagina: a.pagina as number | undefined,
      itensPorPagina: a.itensPorPagina as number | undefined,
    }),
    transform: (data) => ocultarCampos(data, /^nome_proprietario(credito|debito)/),
  },
  {
    name: "listar_inadimplencia",
    title: "Listar inadimplência",
    description: "Devedores em atraso com as cobranças vencidas (valor, multa, juros, link da segunda via).",
    api: "financeiro",
    path: "/inadimplencia",
    inputShape: {
      ...colunasPrincipais,
      ...pagination,
    },
    toQuery: (a) => ({
      apenasColunasPrincipais: principais(a),
      pagina: a.pagina as number | undefined,
      itensPorPagina: a.itensPorPagina as number | undefined,
    }),
  },
  {
    name: "consultar_extrato_caixa",
    title: "Consultar extrato do caixa",
    description: "Lançamentos do caixa num período, paginados no conector (total, totalDePaginas, itens).",
    api: "financeiro",
    path: "/caixa",
    inputShape: {
      dataInicio: date("Início."),
      dataFim: date("Fim."),
      idConta: id("ID da conta (listar_contas_bancarias).").optional(),
      tipo: z.enum(["todos", "creditos", "debitos"]).optional().describe("Padrão: todos."),
      pagina: z.number().int().positive().optional().describe("Página (desde 1)."),
      itensPorPagina: z.number().int().min(1).max(300).optional().describe("Itens por página (padrão: 100)."),
    },
    toQuery: (a) => ({
      dtInicio: toSuperlogicaDate(a.dataInicio),
      dtFim: toSuperlogicaDate(a.dataFim),
      idConta: a.idConta as number | undefined,
      flcreditodebito: a.tipo === "creditos" ? 1 : a.tipo === "debitos" ? 2 : 0,
    }),
    transform: (data, a) => paginarLocalmente(data, a),
  },
  {
    name: "consultar_saldo_caixa",
    title: "Consultar saldo do caixa",
    description: "Saldo atual do caixa, de uma conta ou geral.",
    api: "financeiro",
    path: "/caixa/saldo",
    inputShape: {
      idConta: id("ID da conta (padrão: geral).").optional(),
    },
    toQuery: (a) => ({ idConta: a.idConta as number | undefined }),
  },
  {
    name: "listar_contas_bancarias",
    title: "Listar contas bancárias",
    description: "Contas bancárias e de caixa do financeiro, com IDs.",
    api: "financeiro",
    path: "/contabancos",
    inputShape: {},
  },
  {
    name: "listar_cobrancas_financeiro",
    title: "Listar cobranças do financeiro",
    description: "Cobranças do financeiro (taxas, aluguéis e outras receitas), por status, período, cliente ou conta. porDataDeCredito=true filtra pela data de crédito. Boletos de aluguel do ERP: listar_cobrancas.",
    api: "financeiro",
    path: "/cobranca",
    inputShape: {
      status: z
        .enum(["pendentes", "liquidadas", "canceladas"])
        .optional()
        .describe("Status das cobranças."),
      dataInicio: date("Início.").optional(),
      dataFim: date("Fim.").optional(),
      porDataDeCredito: z.boolean().optional().describe("Período pela data de crédito (padrão: vencimento)."),
      clientes: z.array(z.number().int().positive()).max(50).optional().describe("IDs id_sacado_sac."),
      idConta: id("ID da conta (listar_contas_bancarias).").optional(),
      ...completo,
      ...paginacaoFinanceiro,
    },
    toQuery: (a) => ({
      status: a.status as string | undefined,
      dtInicio: toSuperlogicaDate(a.dataInicio),
      dtFim: toSuperlogicaDate(a.dataFim),
      filtrarpor: a.porDataDeCredito === true ? "credito" : undefined,
      CLIENTES: (a.clientes as number[] | undefined)?.join(","),
      idConta: a.idConta as number | undefined,
      ...paginaQuery(a),
    }),
    transform: (data, a) => recortar(CAMPOS_PRINCIPAIS_COBRANCA_FINANCEIRO)(removerCampos(data, CAMPOS_DE_PAGAMENTO), a),
  },
  {
    name: "listar_contas_a_pagar",
    title: "Listar contas a pagar",
    description: "Contas a pagar (despesas do financeiro) por status e vencimento, com fornecedor, valor, categoria e forma de pagamento. Para despesas, prefira esta ao extrato do caixa.",
    api: "financeiro",
    path: "/despesas",
    inputShape: {
      status: z
        .enum(["pendentes", "liquidadas", "todas"])
        .optional()
        .describe("Padrão: todas."),
      dataInicio: date("Início.").optional(),
      dataFim: date("Fim.").optional(),
      ...completo,
      ...paginacaoFinanceiro,
    },
    // A rota ignora "status" e filtra por flstatus (0 todas, 1 liquidadas, 2 pendentes).
    toQuery: (a) => ({
      flstatus: a.status === "liquidadas" ? 1 : a.status === "pendentes" ? 2 : a.status === "todas" ? 0 : undefined,
      dtInicio: toSuperlogicaDate(a.dataInicio),
      dtFim: toSuperlogicaDate(a.dataFim),
      ...paginaQuery(a),
    }),
    transform: (data, a) => recortar(CAMPOS_PRINCIPAIS_CONTA_A_PAGAR)(removerCampos(data, CAMPOS_DE_PAGAMENTO), a),
  },
  {
    name: "listar_plano_de_contas",
    title: "Listar plano de contas",
    description: "Plano de contas (categorias de receita e despesa). Sem id, lista os planos; com id, as contas do plano.",
    api: "financeiro",
    path: "/planocontas",
    inputShape: { id: id("ID do plano.").optional() },
    toQuery: (a) => ({ id: a.id as number | undefined }),
  },
  {
    name: "listar_centros_custo",
    title: "Listar centros de custo",
    description: "Centros de custo do financeiro.",
    api: "financeiro",
    path: "/centrocustos",
    inputShape: {
      id: id("ID de um centro de custo.").optional(),
      pesquisa: z.string().min(1).max(200).optional().describe("Busca."),
    },
    toQuery: (a) => ({ id: a.id as number | undefined, pesquisa: a.pesquisa as string | undefined }),
  },
  {
    name: "listar_fornecedores",
    title: "Listar fornecedores",
    description: "Fornecedores (favorecidos) do financeiro, com contatos. id_favorecido_fav cruza com as contas a pagar.",
    api: "financeiro",
    path: "/fornecedores",
    inputShape: {
      id: id("ID do fornecedor (id_favorecido_fav).").optional(),
      pesquisa: z.string().min(1).max(200).optional().describe("Nome ou fantasia."),
      ...completo,
      ...paginacaoFinanceiro,
    },
    toQuery: (a) => ({ id: a.id as number | undefined, pesquisa: a.pesquisa as string | undefined, ...paginaQuery(a) }),
    transform: recortar(CAMPOS_PRINCIPAIS_FORNECEDOR),
  },
  {
    name: "listar_clientes_financeiro",
    title: "Listar clientes do financeiro",
    description: "Clientes do financeiro (sacados), com contatos, dia de vencimento e situação. id_sacado_sac cruza com as cobranças.",
    api: "financeiro",
    path: "/clientes",
    inputShape: {
      id: id("ID do cliente (id_sacado_sac).").optional(),
      pesquisa: z.string().min(1).max(200).optional().describe("Nome, e-mail ou telefone."),
      ...completo,
      ...paginacaoFinanceiro,
    },
    toQuery: (a) => ({ id: a.id as number | undefined, pesquisa: a.pesquisa as string | undefined, ...paginaQuery(a) }),
    transform: recortar(CAMPOS_PRINCIPAIS_CLIENTE),
  },
  CLIENTES_POR_SITUACAO,
  {
    name: "listar_receitas_avulsas",
    title: "Listar receitas avulsas (composições)",
    description: "Receitas eventuais de clientes (composições), como taxas e serviços. apenasForaDeCobranca mostra as que ainda não entraram em cobrança.",
    api: "financeiro",
    path: "/composicao",
    inputShape: {
      apenasForaDeCobranca: z.boolean().optional().describe("Só as fora de cobrança."),
      clientes: z.array(z.number().int().positive()).max(50).optional().describe("IDs id_sacado_sac."),
      ...completo,
      ...paginacaoFinanceiro,
    },
    toQuery: (a) => ({
      // Grafia da própria API ("Pertecentes").
      apenasNaoPertecentesACobrancas: a.apenasForaDeCobranca === true ? 1 : undefined,
      CLIENTES: a.clientes as number[] | undefined,
      ...paginaQuery(a),
    }),
    transform: recortar(CAMPOS_PRINCIPAIS_COMPOSICAO),
  },
  {
    name: "listar_notas_fiscais",
    title: "Listar notas fiscais",
    description: "Notas fiscais de serviço por período e cliente, com número, valores, status e link da NFS-e (sem o XML).",
    api: "financeiro",
    path: "/notafiscal",
    inputShape: {
      dataInicio: date("Emissão de.").optional(),
      dataFim: date("Emissão até.").optional(),
      status: statusTexto("Status das notas."),
      clientes: z.array(z.number().int().positive()).max(50).optional().describe("IDs id_sacado_sac."),
      ...completo,
      ...paginacaoFinanceiro,
    },
    toQuery: (a) => ({
      dtInicio: toSuperlogicaDate(a.dataInicio),
      dtFim: toSuperlogicaDate(a.dataFim),
      status: a.status as string | undefined,
      CLIENTES: (a.clientes as number[] | undefined)?.join(","),
      ...paginaQuery(a),
    }),
    transform: (data, a) => recortar(CAMPOS_PRINCIPAIS_NOTA_FISCAL)(removerCampos(data, /xml/i), a),
  },
  {
    name: "listar_formas_pagamento",
    title: "Listar formas de pagamento",
    description: "Formas de pagamento do financeiro (id_forma_pag e nome).",
    api: "financeiro",
    path: "/formasdepagamento",
    inputShape: {},
  },
];

export function superlogicaTools(client: SuperlogicaClient): ToolDefinition[] {
  return SUPERLOGICA_TOOLS.map((spec) => ({
    name: spec.name,
    title: spec.title,
    description: spec.description,
    inputShape: spec.inputShape,
    run: async (args) => {
      const query = spec.toQuery ? spec.toQuery(args) : (args as QueryParams);
      const path = spec.pathFor ? spec.pathFor(args) : spec.path;
      const data =
        spec.api === "financeiro"
          ? await client.getFinanceiro(path as FinanceiroPath, query)
          : await client.get(path as ReadOnlyPath, query);
      return spec.transform ? spec.transform(data, args) : data;
    },
  }));
}
