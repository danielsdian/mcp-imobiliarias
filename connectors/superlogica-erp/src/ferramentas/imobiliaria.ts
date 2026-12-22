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
  naLista,
  ocultarCampos,
  paginaImobiliaria,
  paginarLocalmente,
  pagination,
  principais,
  SAIDA_PAGINADA_LOCAL,
  type SuperlogicaToolSpec,
  saidaImobiliaria,
  saidaImobiliariaOuPaginada,
  selecionarCampos,
  toSuperlogicaDate,
} from "./comum.js";

/** O imóvel da vistoria vem em id_imovel_vis (às vezes em id_imovel_imo). */
function vistoriasDoImovel(data: unknown, idImovel: unknown): unknown {
  return naLista(data, (lista) =>
    lista.filter((v) => {
      if (v === null || typeof v !== "object") return false;
      const r = v as Record<string, unknown>;
      return String(r.id_imovel_vis ?? r.id_imovel_imo) === String(idImovel);
    }),
  );
}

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
    "Lista o cadastro de pessoas do ERP. papel escolhe a rota da API (proprietários, inquilinos etc.) e id e pesquisa filtram dentro dela, sem total nem ordem garantida. Para achar alguém pelo nome, prefira-a a listar_clientes_financeiro: traz o id_pessoa_pes (contratos e imóveis) e o id_sacado_sac (financeiro). Resumo de uma pessoa: situacao_pessoa.",
  outputShape: saidaImobiliaria(
    "Pessoas: id_pessoa_pes, id_sacado_sac, st_nome_pes, telefones, st_email_pes, documento mascarado, cidade.",
  ),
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
      'Lista contratos de locação, sem total e sem ordem garantida. status, inquilinos e proprietarios (id_pessoa_pes de listar_pessoas) e imoveis vão juntos à API. Cada contrato tem mais de 160 campos, e os incluir* somam pessoas e imóveis: acima do limite, a resposta corta em contratos inteiros com o aviso "n de m registros"; repita com itensPorPagina até n e avance pagina. Eventos: historico_contrato; um imóvel: situacao_imovel.',
    outputShape: saidaImobiliaria(
      "Contratos: id_contrato_con, codigo_contrato, id_imovel_imo, dt_inicio_con, dt_fim_con, vl_aluguel_con, fl_status_con; inquilinos e proprietarios_beneficiarios se pedidos.",
    ),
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
      inquilinos: z.array(z.number().int().positive()).optional().describe("id_pessoa_pes dos inquilinos."),
      proprietarios: z.array(z.number().int().positive()).optional().describe("id_pessoa_pes dos proprietários."),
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
      "Lista os eventos registrados num contrato (reajustes, observações e alterações), todos numa resposta, sem paginação e sem ordem garantida. id é o id_contrato_con de listar_contratos. Não traz os dados atuais do contrato: para eles, use listar_contratos ou situacao_imovel.",
    outputShape: saidaImobiliaria("Eventos do contrato."),
    path: "/contratos/historico",
    inputShape: { id: id("ID do contrato.") },
  },
  {
    name: "listar_imoveis",
    title: "Listar imóveis",
    description:
      "Lista imóveis da carteira com o cadastro completo, sem ordem garantida. pesquisa busca pelo endereço ou pelo código (ex.: AP0038); proprietarios (id_pessoa_pes de listar_pessoas), status e id vão juntos à API. pagina e itensPorPagina também vão à API, que não informa o total: avance até a página vir vazia. Para um imóvel com contrato e pendências, use situacao_imovel; para encargos, listar_encargos_imovel.",
    outputShape: saidaImobiliaria(
      "Imóveis: id_imovel_imo, st_identificador_imo, endereço, vl_aluguel_imo, fl_status_imo, proprietarios_beneficiarios e o resto do cadastro.",
    ),
    path: "/imoveis",
    inputShape: {
      id: id("ID do imóvel.").optional(),
      pesquisa: z.string().min(1).max(200).optional().describe("Endereço ou código."),
      proprietarios: z.array(z.number().int().positive()).optional().describe("IDs de proprietários (id_pessoa_pes)."),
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
      "Lista as cidades (tipo=cidades) ou os bairros (tipo=bairros) que têm imóveis cadastrados, cada tipo numa rota própria da API, numa só resposta, sem paginação nem ordem garantida e sem tratamento do conector. Use só para montar filtros geográficos; os imóveis em si vêm de listar_imoveis, que busca pelo endereço. Se a Superlógica barrar uma rajada de chamadas, o conector espera e repete a consulta até duas vezes.",
    outputShape: { data: z.array(z.unknown()).optional().describe("Cidades ou bairros.") },
    path: "/imoveis/cidades",
    pathFor: (a) => (a.tipo === "bairros" ? "/imoveis/bairros" : "/imoveis/cidades"),
    inputShape: { tipo: z.enum(["cidades", "bairros"]).describe("Cidades ou bairros com imóvel cadastrado.") },
    toQuery: () => ({}),
  },
  {
    name: "listar_encargos_imovel",
    title: "Listar encargos de um imóvel",
    description:
      "Lista os encargos configurados num imóvel (IPTU, condomínio, seguros), numa resposta e sem paginação. idImovel é o id_imovel_imo de listar_imoveis ou situacao_imovel. Mostra a configuração, não os lançamentos: para os lançamentos de IPTU da imobiliária, use listar_lancamentos_iptu.",
    outputShape: saidaImobiliaria("Encargos do imóvel."),
    path: "/imoveis/encargos",
    inputShape: { idImovel: id("ID do imóvel.") },
    toQuery: (a) => ({ id_imovel_imo: a.idImovel as number }),
  },
  {
    name: "listar_lancamentos_iptu",
    title: "Listar lançamentos de IPTU",
    description:
      "Lista os lançamentos de IPTU de toda a imobiliária, sem total e sem ordem garantida. pagina e itensPorPagina vão à API: avance pagina até vir uma página vazia, que chega sem a chave data. A API não filtra por imóvel, então cada página mistura imóveis. Para um imóvel, use listar_encargos_imovel (configuração do encargo) ou situacao_imovel.",
    outputShape: saidaImobiliaria("Lançamentos de IPTU."),
    path: "/imoveis/lancamentosiptu",
    inputShape: { ...pagination },
  },
  {
    name: "listar_manutencoes",
    title: "Listar manutenções",
    description:
      "Lista chamados de manutenção com descrição, categoria, prioridade, situação, datas e imóvel. O conector pede à API só a primeira página, com até 500 chamados; id, idImovel, idContrato e status vão à API, e o conector confere os três primeiros de novo na resposta. Depois divide em páginas de 20 por padrão, com total e totalDePaginas. Para eventos, prestadores e orçamentos de um chamado, use detalhar_manutencao; para vistorias, listar_vistorias.",
    path: "/manutencoes",
    outputShape: SAIDA_PAGINADA_LOCAL,
    inputShape: {
      id: id("ID da manutenção.").optional(),
      idImovel: id("ID do imóvel.").optional(),
      idContrato: id("ID do contrato.").optional(),
      status: z.string().min(1).max(50).optional().describe("Status da manutenção."),
      completo: z.boolean().optional().describe("Todos os campos (padrão: só os principais)."),
      pagina: z.number().int().min(1).optional().describe("Página (desde 1)."),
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
      "Lista vistorias de entrada, saída ou periódicas, sem ordem garantida. Sem idImovel, pagina e itensPorPagina vão à API, sem total. Com idImovel, o conector busca até 500 vistorias, filtra pelo imóvel (a API não filtra) e pagina (padrão 20, com total e totalDePaginas). Histórico ou modelos: detalhar_vistoria.",
    outputShape: saidaImobiliariaOuPaginada(
      "Vistorias: id_vistoria_vis, id_imovel_vis, dt_vistoria_vis, fl_tipo_vis, fl_status_vis.",
    ),
    path: "/vistorias",
    inputShape: {
      id: id("ID da vistoria.").optional(),
      idImovel: id("ID do imóvel (filtrado no conector).").optional(),
      idContrato: id("ID do contrato.").optional(),
      tipo: z.enum(["entrada", "saida", "periodica"]).optional().describe("Tipo de vistoria."),
      ...pagination,
    },
    // A API ignora o filtro de imóvel: com idImovel, busca a primeira página com o máximo de itens,
    // filtra e pagina no conector (como em listar_manutencoes).
    toQuery: (a) => ({
      id: a.id as number | undefined,
      id_contrato_con: a.idContrato as number | undefined,
      fl_tipo_vis: a.tipo as string | undefined,
      ...(a.idImovel === undefined ? paginaImobiliaria(a) : { pagina: 1, itensPorPagina: 500 }),
    }),
    transform: (data, a) =>
      a.idImovel === undefined ? data : paginarLocalmente(vistoriasDoImovel(data, a.idImovel), a, 20),
  },
  {
    name: "detalhar_manutencao",
    title: "Detalhes de manutenções",
    description:
      "Consulta os eventos (dado=historico), os prestadores (dado=fornecedores) ou os orçamentos (dado=orcamentos) das manutenções. Com idManutencao, de listar_manutencoes, vêm só os daquele chamado; sem ele, os de todos. A API devolve tudo de uma vez e o conector divide em páginas de 50 por padrão, com total e totalDePaginas: avance pagina até totalDePaginas. Os dados gerais do chamado ficam em listar_manutencoes; as vistorias, em detalhar_vistoria.",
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
      "Consulta o histórico de eventos das vistorias (dado=historico) ou os modelos reutilizáveis (dado=modelos). idVistoria, de listar_vistorias, restringe o histórico; nos dois modos ele, pagina e itensPorPagina vão à API, sem total. Não lista vistorias: para elas, use listar_vistorias; manutenções: detalhar_manutencao.",
    outputShape: saidaImobiliaria("Eventos do histórico ou modelos."),
    path: "/vistorias/historico",
    inputShape: {
      dado: z.enum(["historico", "modelos"]).describe("O que consultar."),
      idVistoria: id("ID da vistoria (para o histórico).").optional(),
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
      "Lista despesas lançadas em contratos de locação, sem total nem ordem garantida. idContrato (id_contrato_con de listar_contratos), id e o período dataInicio e dataFim (DD/MM/AAAA ou AAAA-MM-DD) vão à API como na spec, que não diz qual data o período usa nem o que vem sem filtro: passe ao menos idContrato ou um período. Imóveis desocupados: listar_despesas_imoveis_vagos; contas da imobiliária a fornecedores: listar_contas_a_pagar.",
    outputShape: saidaImobiliaria("Despesas dos contratos."),
    path: "/despesas",
    inputShape: {
      id: id("ID da despesa.").optional(),
      idContrato: id("id_contrato_con (listar_contratos).").optional(),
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
      "Lista despesas lançadas em imóveis desocupados, sem total. idImovel (de listar_imoveis), id, o período e a página vão juntos à API. Com detalhado=true, a consulta usa outra rota, que traz mais campos por lançamento e não aceita id. Os nomes de proprietários vêm ocultos. Para despesas lançadas em contratos, use listar_despesas_contrato; para as contas da própria imobiliária, listar_contas_a_pagar.",
    outputShape: saidaImobiliaria("Despesas dos imóveis vagos."),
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
      "Lista os boletos de aluguel emitidos aos inquilinos, cada um com a composição aninhada (aluguel e encargos), sem total. O período é o vencimento; idCliente (id_sacado_sac) traz todas as cobranças dele, de qualquer contrato. Prefira itensPorPagina pequeno. Liquidação no financeiro: listar_cobrancas_financeiro; atrasos de hoje: listar_inadimplencia.",
    outputShape: saidaImobiliaria("Boletos, cada um com a composição aninhada."),
    path: "/cobrancas",
    inputShape: {
      status: z.enum(["pendentes", "liquidadas", "canceladas", "todos"]).optional().describe("Padrão: pendentes."),
      dataInicio: date("Vencimento de.").optional(),
      dataFim: date("Vencimento até.").optional(),
      idContrato: id("ID do contrato.").optional(),
      idCliente: id("id_sacado_sac: todas as cobranças dele.").optional(),
      ...colunasPrincipais,
      pagina: pagination.pagina,
      itensPorPagina: z
        .number()
        .int()
        .min(1)
        .max(500)
        .optional()
        .describe("Itens por página (cada boleto traz a composição: prefira até 10)."),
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
      "Lista lançamentos de repasse aos proprietários (aluguel, descontos e créditos), sem total e sem ordem garantida. id_repasse_rep preenchido indica item já repassado, e fl_status_imod 0 é pendente e 2 é faturado. O período pode não filtrar, e nomes de proprietários vêm ocultos. Não serve para boletos do inquilino: para eles, use listar_cobrancas.",
    outputShape: saidaImobiliaria(
      "Lançamentos: id_imovel_imo, id_repasse_rep, fl_status_imod, id_proprietariocredito_imod, id_proprietariodebito_imod.",
    ),
    path: "/imoveisdespesa",
    inputShape: {
      apenasNaoRepassados: z.boolean().optional().describe("Só os ainda não repassados."),
      status: z.enum(["pendentes", "faturados", "ativos"]).optional().describe("Status do lançamento, como na API."),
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
      pagina: z.number().int().min(1).optional().describe("Página (desde 1)."),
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
