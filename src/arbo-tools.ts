/**
 * Ferramentas do CRM Superlógica (Arbo Imóveis). Somente leitura.
 */

import { z } from "zod";
import { type ArboImoveisClient, type ArboLeadsClient, arboSearch, detalharImovel, resumirImovel } from "./arbo.js";
import type { ToolDefinition } from "./tools.js";

const page = z.number().int().positive().optional().describe("Página (começa em 1).");
const perPage = z.number().int().min(1).max(100).optional().describe("Itens por página (máximo 100).");
const idParam = (desc: string) => z.union([z.number().int().positive(), z.string().regex(/^[A-Za-z0-9_-]{1,64}$/)]).describe(desc);

interface Paged {
  data?: unknown[];
  [key: string]: unknown;
}

function mapPaged(result: unknown, fn: (item: Record<string, unknown>) => unknown): unknown {
  if (Array.isArray(result)) return result.map((i) => fn(i as Record<string, unknown>));
  const paged = result as Paged;
  if (paged && Array.isArray(paged.data)) return { ...paged, data: paged.data.map((i) => fn(i as Record<string, unknown>)) };
  return result;
}

const CRUZAR =
  "Para cruzar com o ERP, compare `codigo`, `codigo_origem` ou `ref_id` do CRM com o código/referência do imóvel no ERP " +
  "(ferramenta listar_imoveis) e confirme pelo endereço.";

export function arboImoveisTools(client: ArboImoveisClient): ToolDefinition[] {
  return [
    {
      name: "buscar_imoveis_crm",
      title: "Buscar imóveis no CRM",
      description:
        "[CRM Arbo] Busca imóveis no CRM, que tem descrições completas e fotos. Filtra por código, endereço, bairro, cidade, " +
        "condomínio, quartos, valores e texto da descrição. Devolve descrição resumida e até 3 URLs de fotos por imóvel; " +
        `use detalhar_imovel_crm para tudo. ${CRUZAR}`,
      inputShape: {
        codigo: z.string().max(64).optional().describe("Código do imóvel no CRM."),
        codigoOrigem: z.string().max(64).optional().describe("Código de origem (sistema externo, possivelmente o ERP)."),
        refId: z.union([z.number().int(), z.string().max(64)]).optional().describe("ref_id do imóvel no CRM."),
        descricao: z.string().max(200).optional().describe("Texto contido na descrição."),
        logradouro: z.string().max(200).optional().describe("Rua/avenida."),
        bairro: z.string().max(100).optional(),
        cidade: z.string().max(100).optional(),
        estado: z.string().max(2).optional().describe("UF, ex.: SP."),
        condominio: z.string().max(200).optional().describe("Nome do condomínio."),
        quartos: z.number().int().min(0).optional(),
        suites: z.number().int().min(0).optional(),
        vagas: z.number().int().min(0).optional(),
        aluguelMin: z.number().min(0).optional(),
        aluguelMax: z.number().min(0).optional(),
        vendaMin: z.number().min(0).optional(),
        vendaMax: z.number().min(0).optional(),
        mobiliado: z.boolean().optional(),
        ativo: z.boolean().optional().describe("Padrão: true."),
        publicado: z
          .boolean()
          .optional()
          .describe("Filtra pelo status de publicação no site. Se omitido, não filtra (imóveis alugados costumam não estar publicados)."),
        page,
        perPage,
      },
      run: async (a) => {
        const search = arboSearch({
          codigo: a.codigo,
          codigo_origem: a.codigoOrigem,
          ref_id: a.refId,
          descricao: a.descricao,
          end_logradouro: a.logradouro,
          end_bairro: a.bairro,
          end_cidade: a.cidade,
          end_estado: a.estado,
          end_condominio: a.condominio,
          qtd_quartos: a.quartos,
          qtd_suites: a.suites,
          qtd_vagas: a.vagas,
          valor_aluguel_min: a.aluguelMin,
          valor_aluguel_max: a.aluguelMax,
          valor_venda_min: a.vendaMin,
          valor_venda_max: a.vendaMax,
          mobiliado: a.mobiliado,
          // Sempre envia `ativo` para substituir o padrão da API ({ativo: true, publicado: true}),
          // que esconderia os imóveis não publicados no site.
          ativo: a.ativo ?? true,
          publicado: a.publicado,
        });
        const result = await client.listarImoveis({
          page: a.page as number | undefined,
          perPage: a.perPage as number | undefined,
          search,
        });
        return mapPaged(result, (i) => resumirImovel(i));
      },
    },
    {
      name: "detalhar_imovel_crm",
      title: "Detalhar imóvel do CRM",
      description:
        "[CRM Arbo] Todos os dados de um imóvel do CRM: descrição completa, características, valores, corretor e a lista " +
        "completa de URLs das fotos (a principal primeiro).",
      inputShape: { id: idParam("ID do imóvel no CRM (o identificador usado na URL da API, normalmente ref_id ou id).") },
      run: async (a) => {
        const result = await client.imovel(a.id as string | number);
        return Array.isArray(result)
          ? result.map((i) => detalharImovel(i as Record<string, unknown>))
          : detalharImovel(result as Record<string, unknown>);
      },
    },
    {
      name: "listar_condominios_crm",
      title: "Listar condomínios do CRM",
      description: "[CRM Arbo] Lista condomínios cadastrados no CRM (nome, endereço, descrição, características).",
      inputShape: {
        nome: z.string().max(200).optional().describe("Nome do condomínio."),
        page,
        perPage,
      },
      run: async (a) => {
        const result = await client.listarCondominios({
          page: a.page as number | undefined,
          perPage: a.perPage as number | undefined,
          search: arboSearch({ cond_nome: a.nome }),
        });
        return mapPaged(result, (c) => detalharImovel(c));
      },
    },
    {
      name: "detalhar_condominio_crm",
      title: "Detalhar condomínio do CRM",
      description: "[CRM Arbo] Todos os dados de um condomínio, com URLs das fotos.",
      inputShape: { id: idParam("ID do condomínio no CRM.") },
      run: async (a) => detalharImovel((await client.condominio(a.id as string | number)) as Record<string, unknown>),
    },
    {
      name: "listar_tipos_imovel_crm",
      title: "Tipos de imóvel do CRM",
      description: "[CRM Arbo] Lista os tipos de imóvel cadastrados (apartamento, casa, sala...).",
      inputShape: {},
      run: () => client.tiposImovel(),
    },
    {
      name: "listar_cidades_crm",
      title: "Cidades do CRM",
      description: "[CRM Arbo] Cidades com imóveis no CRM e a quantidade em cada uma.",
      inputShape: {},
      run: () => client.cidades(),
    },
    {
      name: "listar_bairros_crm",
      title: "Bairros do CRM",
      description: "[CRM Arbo] Bairros com imóveis no CRM e a quantidade em cada um. Opcionalmente, só de uma cidade.",
      inputShape: { cidade: z.string().min(1).max(100).optional().describe("Nome da cidade.") },
      run: (a) => client.bairros(a.cidade as string | undefined),
    },
    {
      name: "detalhar_proprietario_crm",
      title: "Proprietário de um imóvel no CRM",
      description:
        "[CRM Arbo] Dados de contato do proprietário de um imóvel (nome, e-mail, telefones). Use o prop_id do imóvel. " +
        "CPF e RG vêm mascarados.",
      inputShape: { propId: idParam("prop_id do imóvel (campo prop_id em buscar/detalhar imóvel).") },
      run: (a) => client.proprietario(a.propId as string | number),
    },
  ];
}

export function arboLeadsTools(client: ArboLeadsClient): ToolDefinition[] {
  return [
    {
      name: "listar_leads_crm",
      title: "Listar leads do CRM",
      description:
        "[CRM Arbo] Lista leads (interessados) do CRM com nome, contato, corretor responsável e status. " +
        "Filtra por nome, e-mail, telefone, corretor, status e ativo.",
      inputShape: {
        nome: z.string().max(200).optional(),
        email: z.string().max(200).optional(),
        telefone: z.string().max(30).optional().describe("Só dígitos, com DDD."),
        corretor: z.union([z.number().int(), z.string().max(100)]).optional().describe("ID ou nome do corretor."),
        status: z.union([z.number().int(), z.string().max(100)]).optional().describe("ID ou nome do status do lead."),
        ativo: z.boolean().optional().describe("Padrão da API: true."),
        page,
        perPage,
      },
      run: (a) =>
        client.listarLeads({
          page: a.page as number | undefined,
          perPage: a.perPage as number | undefined,
          search: arboSearch({
            nome: a.nome,
            email: a.email,
            telefone: a.telefone,
            corretor: a.corretor,
            status: a.status,
            ativo: a.ativo,
          }),
        }),
    },
    {
      name: "detalhar_lead_crm",
      title: "Detalhar lead do CRM",
      description: "[CRM Arbo] Todos os dados de um lead do CRM.",
      inputShape: { id: idParam("Código do lead.") },
      run: (a) => client.lead(a.id as string | number),
    },
  ];
}
