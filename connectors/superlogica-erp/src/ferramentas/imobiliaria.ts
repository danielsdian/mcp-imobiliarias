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
  paginarLocalmente,
  pagination,
  principais,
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
    "Cadastro de pessoas do ERP com telefones e e-mail: papel filtra o vínculo (padrão todos), pesquisa busca nome, " +
    "e-mail ou telefone e id traz uma só (id_pessoa_pes); completo=true traz todos os campos. CPF/CNPJ, RG e banco " +
    "mascarados. Contratos, imóveis e pendências de alguém numa chamada: situacao_pessoa.",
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
    pagina: a.pagina as number | undefined,
    itensPorPagina: a.itensPorPagina as number | undefined,
  }),
  transform: (data, a) => (a.completo === true ? data : selecionarCampos(data, CAMPOS_PRINCIPAIS_PESSOA)),
};

export const FERRAMENTAS_IMOBILIARIA: SuperlogicaToolSpec[] = [
  {
    name: "listar_contratos",
    title: "Listar contratos de locação",
    description:
      "Lista contratos de locação por status, imóvel, inquilinos ou proprietários. Dados de pessoas e imóveis vêm só se pedidos (dobram o tamanho); cabem uns 10 por resposta, então filtre e pagine. Para eventos passados, use historico_contrato.",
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
    description:
      "Eventos de um contrato em ordem cronológica (reajustes, observações e alterações), todos de uma vez. Pede o id_contrato_con, que vem de listar_contratos; não traz os dados atuais do contrato, que ficam em listar_contratos.",
    path: "/contratos/historico",
    inputShape: { id: id("ID do contrato.") },
  },
  {
    name: "listar_imoveis",
    title: "Listar imóveis",
    description:
      "Lista imóveis: pesquisa casa endereço ou código (st_identificador_imo, ex.: AP0038), proprietarios filtra por id_pessoa_pes e status por ativos, inativos ou todos; filtros se somam, paginados (até 500/página). Para visão consolidada de um imóvel, prefira situacao_imovel; para encargos, use listar_encargos_imovel.",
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
    description:
      "Lista completa, sem paginação, das cidades (tipo=cidades) ou dos bairros (tipo=bairros) com imóveis cadastrados. Use só para montar filtros geográficos; os imóveis em si vêm de listar_imoveis.",
    path: "/imoveis/cidades",
    pathFor: (a) => (a.tipo === "bairros" ? "/imoveis/bairros" : "/imoveis/cidades"),
    inputShape: { tipo: z.enum(["cidades", "bairros"]).describe("O que listar.") },
    toQuery: () => ({}),
  },
  {
    name: "listar_encargos_imovel",
    title: "Listar encargos de um imóvel",
    description:
      "Encargos configurados num imóvel (IPTU, condomínio, seguros), todos de uma vez; idImovel é o id_imovel_imo de listar_imoveis ou situacao_imovel. Para lançamentos históricos de IPTU, use listar_lancamentos_iptu; para visão geral, situacao_imovel.",
    path: "/imoveis/encargos",
    inputShape: { idImovel: id("ID do imóvel.") },
    toQuery: (a) => ({ id_imovel_imo: a.idImovel as number }),
  },
  {
    name: "listar_lancamentos_iptu",
    title: "Listar lançamentos de IPTU",
    description:
      "Lista os lançamentos de IPTU de toda a imobiliária, em páginas de até 500; não filtra por imóvel. Para a configuração de encargos de um imóvel específico, use listar_encargos_imovel.",
    path: "/imoveis/lancamentosiptu",
    inputShape: { ...pagination },
  },
  {
    name: "listar_manutencoes",
    title: "Listar manutenções",
    description:
      "Lista chamados de manutenção por imóvel, contrato, ID ou status (padrão: 20/página; completo=true traz todos os campos). Para histórico, fornecedores ou orçamentos, use detalhar_manutencao.",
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
    description:
      "Lista vistorias de entrada, saída ou periódicas: idImovel, idContrato, tipo e id se somam e, sem filtro, vêm todas, paginadas (até 500/página). Para os eventos de uma vistoria ou os modelos, use detalhar_vistoria.",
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
    description:
      "Conforme dado, devolve os eventos (historico), os prestadores (fornecedores) ou os orçamentos (orcamentos) das manutenções, 50/página por padrão; idManutencao restringe a um chamado. Use listar_manutencoes antes para localizar o ID e ver os dados gerais.",
    path: "/manutencoes/historico",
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
      "Consulta o histórico de eventos ou os modelos reutilizáveis de vistorias (paginação padrão de 50 por página). Use listar_vistorias antes para localizar o idVistoria e ver dados gerais da vistoria. Com idVistoria, filtra os eventos daquela vistoria; no modo de modelos, idVistoria é ignorado.",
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
    description:
      "Lista despesas de contratos ativos por contrato e período, com paginação. Para imóveis desocupados, use listar_despesas_imoveis_vagos; para contas da imobiliária, use listar_contas_a_pagar.",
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
    description:
      "Lista despesas lançadas em imóveis desocupados, filtradas por idImovel e pelo período dataInicio a dataFim, com paginação (até 500/página). detalhado=true traz mais campos por lançamento e ignora id. Para contratos ativos, use listar_despesas_contrato; para repasses, listar_repasses.",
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
    description:
      "Lista boletos de aluguel do ERP com paginação, filtráveis por cliente, contrato, status e vencimento (use itensPorPagina=10 para ver a composição de cada boleto). Para ranking de atrasos, use listar_inadimplencia; para receitas e cobranças avulsas do financeiro, use listar_cobrancas_financeiro.",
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
      pagina: a.pagina as number | undefined,
      itensPorPagina: a.itensPorPagina as number | undefined,
    }),
  },
  PESSOAS,
  {
    name: "listar_repasses",
    title: "Listar repasses aos proprietários",
    description:
      "Lançamentos de repasse aos proprietários (aluguel, descontos, créditos) por imóvel, contrato ou lançamento, até 100/página; dataInicio/dataFim podem não filtrar. id_repasse_rep preenchido = já repassado; fl_status_imod 0 pendente, 2 faturado. Proprietários vêm por ID (listar_pessoas). Boletos do inquilino: listar_cobrancas.",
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
];
