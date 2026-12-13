/**
 * Definição das ferramentas MCP. Todas são somente leitura e mapeiam 1:1 para
 * rotas GET da especificação oficial da API Superlógica Imobiliárias.
 */

import { z } from "zod";
import type { QueryParams, ReadOnlyPath, SuperlogicaClient } from "./client.js";

const id = (desc: string) => z.number().int().positive().describe(desc);
const date = (desc: string) =>
  z
    .string()
    .regex(/^\d{2}\/\d{2}\/\d{4}$|^\d{4}-\d{2}-\d{2}$/, "Use DD/MM/AAAA ou AAAA-MM-DD")
    .describe(`${desc} Formato DD/MM/AAAA ou AAAA-MM-DD.`);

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

/** Ferramenta MCP pronta para registro: todas são somente leitura. */
export interface ToolDefinition {
  name: string;
  title: string;
  description: string;
  inputShape: z.ZodRawShape;
  run: (args: Record<string, unknown>) => Promise<unknown>;
}

/** Ferramenta da Superlógica: mapeia 1:1 para uma rota GET. */
export interface SuperlogicaToolSpec {
  name: string;
  title: string;
  description: string;
  path: ReadOnlyPath;
  inputShape: z.ZodRawShape;
  /** Converte os argumentos validados nos parâmetros de query da API. */
  toQuery?: (args: Record<string, unknown>) => QueryParams;
}

export const SUPERLOGICA_TOOLS: SuperlogicaToolSpec[] = [
  {
    name: "listar_contratos",
    title: "Listar contratos de locação",
    description:
      "Lista contratos de locação da imobiliária. Permite filtrar por status, imóvel, inquilinos e proprietários, " +
      "e opcionalmente incluir dados de proprietários, inquilinos e imóveis. CPF/CNPJ e dados bancários vêm mascarados.",
    path: "/contratos",
    inputShape: {
      id: id("ID de um contrato específico.").optional(),
      status: z
        .enum(["ativos", "finalizados", "todos", "pendentes", "andamento"])
        .optional()
        .describe("Status dos contratos. Padrão da API: todos."),
      incluirProprietarios: z.boolean().optional().describe("Incluir dados dos proprietários."),
      incluirInquilinos: z.boolean().optional().describe("Incluir dados dos inquilinos."),
      incluirImoveis: z.boolean().optional().describe("Incluir dados dos imóveis."),
      inquilinos: z.array(z.number().int().positive()).optional().describe("IDs de inquilinos."),
      proprietarios: z.array(z.number().int().positive()).optional().describe("IDs de proprietários."),
      imoveis: z.array(z.number().int().positive()).optional().describe("IDs de imóveis."),
      ...pagination,
    },
    toQuery: (a) => ({
      id: a.id as number | undefined,
      comStatus: a.status as string | undefined,
      comDadosDosProprietario: a.incluirProprietarios as boolean | undefined,
      comDadosDosInquilino: a.incluirInquilinos as boolean | undefined,
      comDadosDosImoveis: a.incluirImoveis as boolean | undefined,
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
      "Lista imóveis cadastrados. Aceita busca textual (endereço, código), filtro por proprietários e por status.",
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
    description: "Lista chamados de manutenção, filtrando por imóvel, contrato ou status.",
    path: "/manutencoes",
    inputShape: {
      id: id("ID de uma manutenção específica.").optional(),
      idImovel: id("ID do imóvel.").optional(),
      idContrato: id("ID do contrato.").optional(),
      status: z.string().min(1).max(50).optional().describe("Status da manutenção (valores definidos pela Superlógica)."),
      ...pagination,
    },
    toQuery: (a) => ({
      id: a.id as number | undefined,
      id_imovel_imo: a.idImovel as number | undefined,
      id_contrato_con: a.idContrato as number | undefined,
      comStatus: a.status as string | undefined,
      pagina: a.pagina as number | undefined,
      itensPorPagina: a.itensPorPagina as number | undefined,
    }),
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
];

export function superlogicaTools(client: SuperlogicaClient): ToolDefinition[] {
  return SUPERLOGICA_TOOLS.map((spec) => ({
    name: spec.name,
    title: spec.title,
    description: `[ERP Superlógica] ${spec.description}`,
    inputShape: spec.inputShape,
    run: (args) => client.get(spec.path, spec.toQuery ? spec.toQuery(args) : (args as QueryParams)),
  }));
}
