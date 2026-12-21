// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/** Ferramentas da API Superlógica Imobiliárias. */

import { z } from "zod";
import { CAMPOS_PRINCIPAIS_MANUTENCAO, CAMPOS_PRINCIPAIS_PESSOA } from "./campos.js";
import {
  colunasPrincipais,
  completo,
  date,
  filtrarPor,
  flag,
  id,
  ocultarCampos,
  paginaImobiliaria,
  paginarLocalmente,
  pagination,
  principais,
  SAIDA_PAGINADA_LOCAL,
  type SuperlogicaToolSpec,
  selecionarCampos,
  toSuperlogicaDate,
} from "./comum.js";

/** Rotas de cadastro de pessoas: mesmos filtros (ID, busca textual e paginação). */
type PessoaPath = "/pessoas" | "/proprietarios" | "/locatarios" | "/fiadores" | "/corretores";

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
    "Lista o cadastro de pessoas do ERP com nome, telefones, e-mail, documento mascarado e cidade; completo=true traz tudo. papel escolhe o vínculo, pesquisa busca por nome, e-mail ou telefone e id devolve uma pessoa. Contratos e pendências de alguém: situacao_pessoa.",
  path: "/pessoas",
  pathFor: (a) => ROTA_PAPEL[(a.papel as string | undefined) ?? "todos"] ?? "/pessoas",
  inputShape: {
    papel: z
      .enum(["todos", "proprietarios", "inquilinos", "fiadores", "corretores"])
      .optional()
      .describe("Padrão: todos."),
    id: id("id_pessoa_pes.").optional(),
    pesquisa: z.string().min(1).max(200).optional().describe("Nome, e-mail ou telefone."),
    ...completo,
    ...pagination,
  },
  toQuery: (a) => ({
    id: a.id as number | undefined,
    pesquisa: a.pesquisa as string | undefined,
    ...paginaImobiliaria(a),
  }),
  transform: (data, a) => (a.completo === true ? data : selecionarCampos(data, CAMPOS_PRINCIPAIS_PESSOA)),
};

export const FERRAMENTAS_IMOBILIARIA: SuperlogicaToolSpec[] = [
  {
    name: "listar_contratos",
    title: "Listar contratos de locação",
    description:
      "Lista contratos de locação por id, status, imóveis, inquilinos ou proprietários. Cada contrato tem mais de 160 campos (pessoas e imóveis só se pedidos), e a resposta é cortada por tamanho depois de uns 10: filtre ou use itensPorPagina pequeno. Eventos passados: historico_contrato.",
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
      ...paginaImobiliaria(a),
    }),
  },
  {
    name: "historico_contrato",
    title: "Histórico de um contrato",
    description:
      "Lista os eventos registrados num contrato (reajustes, observações e alterações), todos numa resposta. O parâmetro id recebe o id_contrato_con de listar_contratos, onde também ficam os dados atuais do contrato.",
    path: "/contratos/historico",
    inputShape: { id: id("ID do contrato.") },
  },
  {
    name: "listar_imoveis",
    title: "Listar imóveis",
    description:
      "Lista imóveis da carteira com o cadastro de cada um. pesquisa procura pelo endereço ou pelo código (st_identificador_imo, ex.: AP0038) e proprietarios filtra por id_pessoa_pes. Visão consolidada de um imóvel: situacao_imovel; encargos: listar_encargos_imovel.",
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
      ...paginaImobiliaria(a),
    }),
  },
  {
    name: "listar_cidades_bairros",
    title: "Listar cidades ou bairros",
    description:
      "Lista as cidades ou os bairros que têm imóveis cadastrados, numa só resposta e sem paginação. Use só para montar filtros geográficos; os imóveis em si vêm de listar_imoveis.",
    path: "/imoveis/cidades",
    pathFor: (a) => (a.tipo === "bairros" ? "/imoveis/bairros" : "/imoveis/cidades"),
    inputShape: { tipo: z.enum(["cidades", "bairros"]).describe("O que listar.") },
    toQuery: () => ({}),
  },
  {
    name: "listar_encargos_imovel",
    title: "Listar encargos de um imóvel",
    description:
      "Lista os encargos configurados num imóvel (IPTU, condomínio, seguros), numa resposta e sem paginação; o ID é o id_imovel_imo de listar_imoveis ou situacao_imovel. Lançamentos de IPTU da imobiliária: listar_lancamentos_iptu.",
    path: "/imoveis/encargos",
    inputShape: { idImovel: id("ID do imóvel.") },
    toQuery: (a) => ({ id_imovel_imo: a.idImovel as number }),
  },
  {
    name: "listar_lancamentos_iptu",
    title: "Listar lançamentos de IPTU",
    description:
      "Lista os lançamentos de IPTU de toda a imobiliária, página a página; a API não filtra por imóvel, então cada página mistura imóveis. Para um imóvel específico, use listar_encargos_imovel (configuração do encargo) ou situacao_imovel.",
    path: "/imoveis/lancamentosiptu",
    inputShape: { ...pagination },
  },
  {
    name: "listar_manutencoes",
    title: "Listar manutenções",
    description:
      "Lista chamados de manutenção com descrição, categoria, prioridade, situação, datas e imóvel; completo=true traz tudo. A API ignora os filtros de imóvel e contrato, então o conector filtra e pagina, com total e totalDePaginas. Eventos, prestadores ou orçamentos: detalhar_manutencao.",
    path: "/manutencoes",
    outputShape: SAIDA_PAGINADA_LOCAL,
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
    description:
      "Lista vistorias de entrada, saída ou periódicas, por id, imóvel, contrato ou tipo; sem filtro vêm todas, em páginas. Para o histórico de eventos de uma vistoria ou os modelos, use detalhar_vistoria; para chamados de manutenção, listar_manutencoes.",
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
      ...paginaImobiliaria(a),
    }),
  },
  {
    name: "detalhar_manutencao",
    title: "Detalhes de manutenções",
    description:
      "Consulta os eventos (historico), os prestadores (fornecedores) ou os orçamentos (orcamentos) das manutenções, paginados pelo conector (padrão 50, com total e totalDePaginas). Sem idManutencao vêm os de todos os chamados. O ID e os dados gerais vêm de listar_manutencoes; vistorias: detalhar_vistoria.",
    path: "/manutencoes/historico",
    outputShape: SAIDA_PAGINADA_LOCAL,
    inputShape: {
      dado: z.enum(["historico", "fornecedores", "orcamentos"]).describe("O que consultar."),
      idManutencao: id("ID da manutenção.").optional(),
      ...pagination,
    },
    pathFor: (a) =>
      a.dado === "fornecedores"
        ? "/manutencoes/fornecedores"
        : a.dado === "orcamentos"
          ? "/manutencoes/orcamentos"
          : "/manutencoes/historico",
    toQuery: (a) => ({ id: a.idManutencao as number | undefined }),
    transform: (data, a) => paginarLocalmente(filtrarPor(data, "id_manutencao_man", a.idManutencao), a, 50),
  },
  {
    name: "detalhar_vistoria",
    title: "Detalhes de vistorias",
    description:
      "Consulta o histórico de eventos das vistorias (dado=historico) ou os modelos de vistoria reutilizáveis (dado=modelos). idVistoria restringe o histórico a uma vistoria; o ID e os dados gerais vêm de listar_vistorias. Para chamados de manutenção, use detalhar_manutencao.",
    path: "/vistorias/historico",
    inputShape: {
      dado: z.enum(["historico", "modelos"]).describe("O que consultar."),
      idVistoria: id("ID da vistoria.").optional(),
      ...pagination,
    },
    pathFor: (a) => (a.dado === "modelos" ? "/vistorias/modelos" : "/vistorias/historico"),
    toQuery: (a) => ({
      id: a.idVistoria as number | undefined,
      ...paginaImobiliaria(a),
    }),
  },
  {
    name: "listar_despesas_contrato",
    title: "Listar despesas de contrato",
    description:
      "Lista as despesas lançadas em contratos de locação, por contrato, por despesa ou pelo período, em páginas. Para despesas de imóveis desocupados, use listar_despesas_imoveis_vagos; para as contas da própria imobiliária com fornecedores, listar_contas_a_pagar.",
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
      ...paginaImobiliaria(a),
    }),
  },
  {
    name: "listar_despesas_imoveis_vagos",
    title: "Listar despesas de imóveis vagos",
    description:
      "Lista as despesas lançadas em imóveis desocupados, por imóvel, despesa ou período; detalhado=true usa outra rota com mais campos e ignora id. Nomes de proprietários vêm ocultos (cruze o ID em listar_pessoas). Contratos: listar_despesas_contrato; contas da imobiliária: listar_contas_a_pagar.",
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
      ...paginaImobiliaria(a),
    }),
  },
  {
    name: "listar_cobrancas",
    title: "Listar cobranças (boletos) de aluguel",
    description:
      "Lista os boletos de aluguel emitidos pelo ERP aos inquilinos, por status, vencimento, contrato ou cliente; com itensPorPagina=10 a API inclui a composição de cada boleto. Cobranças do módulo financeiro: listar_cobrancas_financeiro; itens ainda sem boleto: listar_receitas_avulsas; atrasos de hoje: listar_inadimplencia.",
    path: "/cobrancas",
    inputShape: {
      status: z.enum(["pendentes", "liquidadas", "canceladas", "todos"]).optional().describe("Padrão: pendentes."),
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
      ...paginaImobiliaria(a),
    }),
  },
  PESSOAS,
  {
    name: "listar_repasses",
    title: "Listar repasses aos proprietários",
    description:
      "Lista os lançamentos de repasse aos proprietários (aluguel, descontos, créditos) por imóvel, contrato ou lançamento. id_repasse_rep preenchido indica item já repassado; fl_status_imod 0 é pendente e 2 é faturado; o período pode não filtrar. Nomes de proprietários vêm ocultos (use o ID em listar_pessoas). Boletos do inquilino: listar_cobrancas.",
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
      ...paginaImobiliaria(a),
    }),
    transform: (data) => ocultarCampos(data, /^nome_proprietario(credito|debito)/),
  },
];
