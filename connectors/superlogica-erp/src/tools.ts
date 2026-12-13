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
    .describe(`${desc} Formato DD/MM/AAAA ou AAAA-MM-DD.`);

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
    .describe("Número da página (começa em 1). Parâmetro não documentado na spec; a API pode ignorá-lo."),
  itensPorPagina: z
    .number()
    .int()
    .min(1)
    .max(500)
    .optional()
    .describe("Itens por página. Parâmetro não documentado na spec; a API pode ignorá-lo."),
};

/**
 * Pede à API só as colunas principais de cada registro. Ligado por padrão: sem ele,
 * poucos contratos já passam do limite de tamanho da resposta.
 */
const colunasPrincipais = {
  apenasColunasPrincipais: z
    .boolean()
    .optional()
    .describe("Trazer só as colunas principais (padrão: sim). Use false para ver todos os campos de poucos registros."),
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
  pathFor?: (args: Record<string, unknown>) => ReadOnlyPath;
} & ({ api?: "imobiliaria"; path: ReadOnlyPath } | { api: "financeiro"; path: FinanceiroPath });


/**
 * Oculta campos que identificam terceiros pelo nome (ex.: nome_proprietariocredito_imod) em
 * respostas onde o ID basta para cruzar com listar_proprietarios.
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
  completo: z.boolean().optional().describe("Trazer todos os campos (padrão: só os principais). Use com poucos itens."),
};

/** Paginação que a API Financeiro respeita (conferida com a API real). */
const paginacaoFinanceiro = {
  pagina: z.number().int().positive().optional().describe("Número da página (começa em 1)."),
  itensPorPagina: z.number().int().min(1).max(200).optional().describe("Itens por página (ex.: 50)."),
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

function situacaoClientesTool(name: string, title: string, path: "/clientes/inadimplencia" | "/clientes/adimplentes", quem: string, extra: string): SuperlogicaToolSpec {
  return {
    name,
    title,
    description:
      `Lista os clientes do financeiro ${quem} numa data (posicaoEm; padrão: hoje), pela API Financeiro.${extra} ` +
      "Por padrão vêm as colunas principais; completo=true traz tudo. CPF/CNPJ e RG vêm mascarados.",
    api: "financeiro",
    path,
    inputShape: {
      posicaoEm: date("Data de referência (padrão da API: hoje).").optional(),
      clientes: z.array(z.number().int().positive()).max(50).optional().describe("IDs de clientes (id_sacado_sac)."),
      ...completo,
      ...paginacaoFinanceiro,
    },
    toQuery: (a) => ({
      posicaoEm: toSuperlogicaDate(a.posicaoEm),
      ...(path === "/clientes/inadimplencia"
        ? { CLIENTES: a.clientes as number[] | undefined }
        : { ids: (a.clientes as number[] | undefined)?.join(",") }),
      ...paginaQuery(a),
    }),
    transform: path === "/clientes/inadimplencia" ? recortarInadimplentes : recortar(CAMPOS_PRINCIPAIS_CLIENTE),
  };
}

function pessoaTool(name: string, title: string, path: PessoaPath, quem: string, extra = ""): SuperlogicaToolSpec {
  return {
    name,
    title,
    description:
      `Lista ${quem} cadastrados no ERP, com nome, contatos (telefone, celular, e-mail) e endereço. ` +
      "Busque por nome com pesquisa, ou traga um cadastro pelo ID (id_pessoa_pes, que aparece nos contratos). " +
      "Por padrão vêm só as colunas principais (ID, nome, telefones, e-mail, CPF/CNPJ mascarado, cidade); use " +
      "completo=true para todos os campos de poucos cadastros. CPF/CNPJ, RG e dados bancários vêm mascarados." +
      extra,
    path,
    inputShape: {
      id: id("ID da pessoa (id_pessoa_pes).").optional(),
      pesquisa: z.string().min(1).max(200).optional().describe("Texto livre para busca (nome, e-mail, telefone)."),
      completo: z.boolean().optional().describe("Trazer todos os campos do cadastro (padrão: só os principais)."),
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
}

export const SUPERLOGICA_TOOLS: SuperlogicaToolSpec[] = [
  {
    name: "listar_contratos",
    title: "Listar contratos de locação",
    description:
      "Lista contratos de locação da imobiliária. Permite filtrar por status, imóvel, inquilinos e proprietários, " +
      "e opcionalmente incluir dados de proprietários, inquilinos e imóveis (desligados por padrão, porque cada " +
      "contrato fica com o dobro do tamanho). Cabem cerca de 10 contratos por resposta: filtre e use itensPorPagina. " +
      "CPF/CNPJ e dados bancários vêm mascarados.",
    path: "/contratos",
    inputShape: {
      id: id("ID de um contrato específico.").optional(),
      status: z
        .enum(["ativos", "finalizados", "todos", "pendentes", "andamento"])
        .optional()
        .describe("Status dos contratos. Padrão da API: todos."),
      incluirProprietarios: z.boolean().optional().describe("Incluir dados dos proprietários e beneficiários (padrão: não)."),
      incluirInquilinos: z.boolean().optional().describe("Incluir dados dos inquilinos (padrão: não)."),
      incluirImoveis: z.boolean().optional().describe("Incluir dados e encargos dos imóveis (padrão: não)."),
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
    description: "Retorna o histórico de eventos (reajustes, observações, alterações) de um contrato.",
    path: "/contratos/historico",
    inputShape: { id: id("ID do contrato.") },
  },
  {
    name: "listar_imoveis",
    title: "Listar imóveis",
    description:
      "Lista imóveis cadastrados. Aceita busca textual (endereço ou código do imóvel), filtro por proprietários e por " +
      "status. O código do imóvel na imobiliária (ex.: AP0038) fica no campo st_identificador_imo; é por ele que se " +
      "cruza com o CRM.",
    path: "/imoveis",
    inputShape: {
      id: id("ID de um imóvel específico.").optional(),
      pesquisa: z.string().min(1).max(200).optional().describe("Texto livre para busca (endereço, código etc.)."),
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
    name: "listar_cidades",
    title: "Listar cidades",
    description: "Lista as cidades que têm imóveis cadastrados.",
    path: "/imoveis/cidades",
    inputShape: {},
  },
  {
    name: "listar_bairros",
    title: "Listar bairros",
    description: "Lista os bairros que têm imóveis cadastrados.",
    path: "/imoveis/bairros",
    inputShape: {},
  },
  {
    name: "listar_encargos_imovel",
    title: "Listar encargos de um imóvel",
    description: "Lista os encargos (IPTU, condomínio, seguros etc.) configurados para um imóvel.",
    path: "/imoveis/encargos",
    inputShape: { idImovel: id("ID do imóvel.") },
    toQuery: (a) => ({ id_imovel_imo: a.idImovel as number }),
  },
  {
    name: "listar_lancamentos_iptu",
    title: "Listar lançamentos de IPTU",
    description: "Consulta os lançamentos de IPTU registrados na imobiliária.",
    path: "/imoveis/lancamentosiptu",
    inputShape: { ...pagination },
  },
  {
    name: "listar_manutencoes",
    title: "Listar manutenções",
    description:
      "Lista chamados de manutenção, filtrando por imóvel, contrato, ID ou status. A API devolve todos os chamados " +
      "de uma vez, então o conector filtra e pagina (20 por página). Por padrão vêm as colunas principais (imóvel, " +
      "descrição, categoria, situação, datas e IDs de proprietário, inquilino e contrato); completo=true traz tudo.",
    path: "/manutencoes",
    inputShape: {
      id: id("ID de uma manutenção específica.").optional(),
      idImovel: id("ID do imóvel.").optional(),
      idContrato: id("ID do contrato.").optional(),
      status: z.string().min(1).max(50).optional().describe("Status da manutenção (valores definidos pela Superlógica)."),
      completo: z.boolean().optional().describe("Trazer todos os campos de cada chamado (padrão: só os principais)."),
      pagina: z.number().int().positive().optional().describe("Página do resultado (começa em 1)."),
      itensPorPagina: z.number().int().min(1).max(100).optional().describe("Chamados por página (padrão: 20)."),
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
    description: "Lista vistorias de entrada, saída ou periódicas, por imóvel ou contrato.",
    path: "/vistorias",
    inputShape: {
      id: id("ID de uma vistoria específica.").optional(),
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
    description:
      "Consulta dados complementares das manutenções: histórico de andamento, fornecedores ou orçamentos. " +
      "Informe o ID da manutenção (de listar_manutencoes) para limitar a uma só (filtrado pelo conector, porque a " +
      "API devolve todas). A resposta vem paginada.",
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
    description:
      "Consulta dados complementares das vistorias: histórico ou modelos de vistoria. Informe o ID da vistoria (de listar_vistorias) para limitar a uma só. A spec não documenta os " +
      "filtros dessas rotas; se o ID for ignorado, a resposta traz todas.",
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
    description: "Lista despesas lançadas em contratos de locação, por contrato e período.",
    path: "/despesas",
    inputShape: {
      id: id("ID de uma despesa específica.").optional(),
      idContrato: id("ID do contrato.").optional(),
      dataInicio: date("Data inicial do período.").optional(),
      dataFim: date("Data final do período.").optional(),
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
    description: "Lista despesas de imóveis desocupados (pagas pela imobiliária ou proprietário), por imóvel e período.",
    path: "/imoveisdespesa",
    inputShape: {
      id: id("ID de uma despesa específica.").optional(),
      idImovel: id("ID do imóvel.").optional(),
      dataInicio: date("Data inicial do período.").optional(),
      dataFim: date("Data final do período.").optional(),
      ...pagination,
    },
    toQuery: (a) => ({
      id: a.id as number | undefined,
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
    description:
      "Lista as cobranças de aluguel emitidas aos inquilinos, por status e período de vencimento. Use status " +
      "'pendentes' para ver o que está em aberto; para atrasos consolidados, prefira listar_inadimplencia. " +
      "Cada cobrança traz a composição (aluguel, encargos), então use itensPorPagina pequeno (ex.: 10).",
    path: "/cobrancas",
    inputShape: {
      status: z
        .enum(["pendentes", "liquidadas", "canceladas", "todos"])
        .optional()
        .describe("Status das cobranças. Padrão da API: pendentes."),
      dataInicio: date("Início do período de vencimento.").optional(),
      dataFim: date("Fim do período de vencimento.").optional(),
      idContrato: id("ID do contrato (só as cobranças dele).").optional(),
      idCliente: id("ID do cliente/sacado (id_sacado_sac): todas as cobranças dele.").optional(),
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
  pessoaTool(
    "listar_pessoas",
    "Listar pessoas (todos os cadastros)",
    "/pessoas",
    "todas as pessoas (proprietários, inquilinos, fiadores e outros)",
    " Para um papel específico, prefira listar_proprietarios, listar_inquilinos, listar_fiadores ou listar_corretores.",
  ),
  pessoaTool("listar_proprietarios", "Listar proprietários", "/proprietarios", "os proprietários (e beneficiários) de imóveis"),
  pessoaTool("listar_inquilinos", "Listar inquilinos", "/locatarios", "os inquilinos (locatários)"),
  pessoaTool("listar_fiadores", "Listar fiadores", "/fiadores", "os fiadores de contratos"),
  pessoaTool("listar_corretores", "Listar corretores", "/corretores", "os corretores"),
  {
    name: "listar_despesas_imoveis_vagos_detalhado",
    title: "Listagem detalhada de despesas de imóveis vagos",
    description:
      "Versão detalhada de listar_despesas_imoveis_vagos (GET /imoveisdespesa/listar), com mais campos por " +
      "lançamento. Use quando a listagem simples não trouxer o que precisa; filtre por imóvel e pagine.",
    path: "/imoveisdespesa/listar",
    inputShape: {
      idImovel: id("ID do imóvel.").optional(),
      dataInicio: date("Data inicial do período.").optional(),
      dataFim: date("Data final do período.").optional(),
      ...pagination,
    },
    toQuery: (a) => ({
      id_imovel_imo: a.idImovel as number | undefined,
      dtInicio: toSuperlogicaDate(a.dataInicio),
      dtFim: toSuperlogicaDate(a.dataFim),
      pagina: a.pagina as number | undefined,
      itensPorPagina: a.itensPorPagina as number | undefined,
    }),
    transform: (data) => ocultarCampos(data, /^nome_proprietario(credito|debito)/),
  },
  {
    name: "listar_repasses",
    title: "Listar repasses aos proprietários",
    description:
      "Lista os lançamentos de repasse aos proprietários (aluguel recebido, descontos e créditos), pela rota de " +
      "despesas de imóveis. Use apenasNaoRepassados para ver o que ainda falta repassar; id_repasse_rep preenchido " +
      "indica que o item já foi repassado. fl_status_imod: 0 = pendente, 2 = faturado. Os proprietários vêm por ID " +
      "(id_proprietariocredito_imod e id_proprietariodebito_imod): use listar_proprietarios para os dados de contato.",
    path: "/imoveisdespesa",
    inputShape: {
      apenasNaoRepassados: z.boolean().optional().describe("Só os itens ainda não repassados (padrão: todos)."),
      status: z.enum(["pendentes", "faturados", "ativos"]).optional().describe("Status do lançamento."),
      semBoleto: z.boolean().optional().describe("Só os lançamentos sem boleto emitido."),
      idImovel: id("ID do imóvel (id_imovel_imo).").optional(),
      idContrato: id("ID do contrato (id_contrato_con).").optional(),
      idImovelSemContrato: id("ID de um imóvel sem contrato ativo.").optional(),
      idLancamento: id("ID de um lançamento específico.").optional(),
      proprietariosSemContrato: z
        .array(z.number().int().positive())
        .max(50)
        .optional()
        .describe("IDs de proprietários de imóveis sem contrato."),
      dataInicio: date("Início do período (efeito na API ainda não confirmado).").optional(),
      dataFim: date("Fim do período (efeito na API ainda não confirmado).").optional(),
      pagina: z.number().int().positive().optional().describe("Página do resultado (começa em 1)."),
      itensPorPagina: z.number().int().min(1).max(100).optional().describe("Itens por página (ex.: 50)."),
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
    description:
      "Lista os devedores em atraso, pela API Financeiro. Cada devedor traz as cobranças vencidas (vencimento, " +
      "valor emitido, multa, juros, encargos e link da segunda via). Use para saber quem está devendo e quanto.",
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
    description:
      "Lista os lançamentos do caixa (entradas e saídas) em um período, pela API Financeiro. Um mês pode ter " +
      "centenas de lançamentos: a resposta vem paginada (total, totalDePaginas, itens). Use " +
      "listar_contas_bancarias para obter o ID de uma conta e filtrar por ela.",
    api: "financeiro",
    path: "/caixa",
    inputShape: {
      dataInicio: date("Início do período (obrigatório)."),
      dataFim: date("Fim do período (obrigatório)."),
      idConta: id("ID da conta bancária (de listar_contas_bancarias).").optional(),
      tipo: z.enum(["todos", "creditos", "debitos"]).optional().describe("Entradas, saídas ou ambos (padrão: todos)."),
      pagina: z.number().int().positive().optional().describe("Página do resultado (começa em 1)."),
      itensPorPagina: z.number().int().min(1).max(300).optional().describe("Lançamentos por página (padrão: 100)."),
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
    description: "Retorna o saldo atual do caixa (com o último lançamento), de uma conta ou geral, pela API Financeiro.",
    api: "financeiro",
    path: "/caixa/saldo",
    inputShape: {
      idConta: id("ID da conta bancária (de listar_contas_bancarias). Sem ele, saldo geral.").optional(),
    },
    toQuery: (a) => ({ idConta: a.idConta as number | undefined }),
  },
  {
    name: "listar_contas_bancarias",
    title: "Listar contas bancárias",
    description:
      "Lista as contas bancárias e de caixa cadastradas no financeiro, com seus IDs. Agência e número da conta vêm mascarados.",
    api: "financeiro",
    path: "/contabancos",
    inputShape: {},
  },
  {
    name: "listar_cobrancas_financeiro",
    title: "Listar cobranças do financeiro",
    description:
      "Lista as cobranças do módulo financeiro (taxas, aluguéis e outras receitas da imobiliária), por status, " +
      "período, cliente ou conta, pela API Financeiro. Use status 'pendentes' ou 'liquidadas'; com " +
      "porDataDeCredito=true o período vale para a data de crédito. Por padrão vêm as colunas principais (cliente, " +
      "vencimento, liquidação, crédito, valores, status e link da segunda via); completo=true traz tudo, menos " +
      "tokens, cartão e Pix, que nunca saem. Para os boletos de aluguel do ERP, use listar_cobrancas.",
    api: "financeiro",
    path: "/cobranca",
    inputShape: {
      status: z
        .enum(["pendentes", "liquidadas", "canceladas"])
        .optional()
        .describe("Status das cobranças (a API ignora outros valores). Para as creditadas, use porDataDeCredito."),
      dataInicio: date("Início do período.").optional(),
      dataFim: date("Fim do período.").optional(),
      porDataDeCredito: z.boolean().optional().describe("Filtrar o período pela data de crédito (padrão: vencimento)."),
      clientes: z.array(z.number().int().positive()).max(50).optional().describe("IDs de clientes (id_sacado_sac)."),
      idConta: id("ID da conta bancária (de listar_contas_bancarias).").optional(),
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
    description:
      "Lista as contas a pagar da imobiliária (despesas do financeiro), por status e período de vencimento, com " +
      "fornecedor, valor, histórico, categoria e forma de pagamento. Prefira esta ferramenta ao extrato do caixa " +
      "para despesas: ela é paginada pela API. Por padrão vêm as colunas principais; completo=true traz tudo. " +
      "Dados bancários vêm mascarados.",
    api: "financeiro",
    path: "/despesas",
    inputShape: {
      status: z
        .enum(["pendentes", "liquidadas", "todas"])
        .optional()
        .describe("Pendentes, liquidadas ou todas (padrão da API: todas)."),
      dataInicio: date("Início do período.").optional(),
      dataFim: date("Fim do período.").optional(),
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
    description:
      "Consulta o plano de contas do financeiro (categorias de receita e despesa, com código como 1.1.1, " +
      "descrição e natureza). Sem id, lista os planos existentes; com o id de um plano, lista as contas dele. " +
      "Serve para entender as categorias das contas a pagar, das cobranças e do caixa.",
    api: "financeiro",
    path: "/planocontas",
    inputShape: { id: id("ID do plano de contas (da chamada sem id).").optional() },
    toQuery: (a) => ({ id: a.id as number | undefined }),
  },
  {
    name: "listar_centros_custo",
    title: "Listar centros de custo",
    description: "Lista os centros de custo do financeiro (ID, nome, descrição e se é o padrão).",
    api: "financeiro",
    path: "/centrocustos",
    inputShape: {
      id: id("ID de um centro de custo.").optional(),
      pesquisa: z.string().min(1).max(200).optional().describe("Texto livre para busca."),
    },
    toQuery: (a) => ({ id: a.id as number | undefined, pesquisa: a.pesquisa as string | undefined }),
  },
  {
    name: "listar_fornecedores",
    title: "Listar fornecedores",
    description:
      "Lista os fornecedores (favorecidos) do financeiro, com nome, nome fantasia, cidade, telefone e e-mail. " +
      "O ID (id_favorecido_fav) cruza com as contas a pagar. Por padrão vêm as colunas principais; completo=true " +
      "traz tudo. CNPJ, RG, conta, agência e Pix vêm mascarados.",
    api: "financeiro",
    path: "/fornecedores",
    inputShape: {
      id: id("ID do fornecedor (id_favorecido_fav).").optional(),
      pesquisa: z.string().min(1).max(200).optional().describe("Texto livre para busca (nome, fantasia)."),
      ...completo,
      ...paginacaoFinanceiro,
    },
    toQuery: (a) => ({ id: a.id as number | undefined, pesquisa: a.pesquisa as string | undefined, ...paginaQuery(a) }),
    transform: recortar(CAMPOS_PRINCIPAIS_FORNECEDOR),
  },
  {
    name: "listar_clientes_financeiro",
    title: "Listar clientes do financeiro",
    description:
      "Lista os clientes do financeiro (quem recebe cobrança: inquilinos, proprietários e outros), com nome, " +
      "telefone, e-mail, dia de vencimento, situação e cidade. O ID (id_sacado_sac) cruza com as cobranças. " +
      "Por padrão vêm as colunas principais; completo=true traz tudo. CPF/CNPJ e RG vêm mascarados.",
    api: "financeiro",
    path: "/clientes",
    inputShape: {
      id: id("ID do cliente (id_sacado_sac).").optional(),
      pesquisa: z.string().min(1).max(200).optional().describe("Texto livre para busca (nome, e-mail, telefone)."),
      ...completo,
      ...paginacaoFinanceiro,
    },
    toQuery: (a) => ({ id: a.id as number | undefined, pesquisa: a.pesquisa as string | undefined, ...paginaQuery(a) }),
    transform: recortar(CAMPOS_PRINCIPAIS_CLIENTE),
  },
  situacaoClientesTool(
    "listar_clientes_inadimplentes",
    "Listar clientes inadimplentes numa data",
    "/clientes/inadimplencia",
    "inadimplentes",
    " Cada cliente traz as cobranças em aberto (recebimento), com vencimento, valores e link da segunda via.",
  ),
  situacaoClientesTool("listar_clientes_adimplentes", "Listar clientes em dia numa data", "/clientes/adimplentes", "em dia", ""),
  {
    name: "listar_receitas_avulsas",
    title: "Listar receitas avulsas (composições)",
    description:
      "Lista as receitas eventuais lançadas para clientes do financeiro (composições), como taxas e serviços, com " +
      "descrição, valor, mês de referência, vencimento e status. Use apenasForaDeCobranca para ver o que ainda " +
      "não entrou em nenhuma cobrança.",
    api: "financeiro",
    path: "/composicao",
    inputShape: {
      apenasForaDeCobranca: z.boolean().optional().describe("Só as que ainda não pertencem a uma cobrança."),
      clientes: z.array(z.number().int().positive()).max(50).optional().describe("IDs de clientes (id_sacado_sac)."),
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
    description:
      "Lista as notas fiscais de serviço emitidas pelo financeiro, por período e cliente, com número, emissão, " +
      "valores, status, link da NFS-e e a cobrança ligada. O XML da nota nunca vem (cada um tem cerca de 14 KB). " +
      "Por padrão vêm as colunas principais; completo=true traz o resto.",
    api: "financeiro",
    path: "/notafiscal",
    inputShape: {
      dataInicio: date("Início do período de emissão.").optional(),
      dataFim: date("Fim do período de emissão.").optional(),
      status: statusTexto("Status das notas (valores definidos pela Superlógica)."),
      clientes: z.array(z.number().int().positive()).max(50).optional().describe("IDs de clientes (id_sacado_sac)."),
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
    description:
      "Tabela das formas de pagamento do financeiro (id_forma_pag e nome, como boleto, Pix ou transferência). " +
      "Use para traduzir o id_forma_pag de cobranças, contas a pagar e fornecedores.",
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
      const data =
        spec.api === "financeiro"
          ? await client.getFinanceiro(spec.path, query)
          : await client.get(spec.pathFor ? spec.pathFor(args) : spec.path, query);
      return spec.transform ? spec.transform(data, args) : data;
    },
  }));
}
