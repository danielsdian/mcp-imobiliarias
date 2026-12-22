// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/** Ferramentas da API Financeiro (mesmos tokens). */

import { z } from "zod";
import {
  CAMPOS_DE_PAGAMENTO,
  CAMPOS_PRINCIPAIS_CLIENTE,
  CAMPOS_PRINCIPAIS_COBRANCA_FINANCEIRO,
  CAMPOS_PRINCIPAIS_COMPOSICAO,
  CAMPOS_PRINCIPAIS_CONTA_A_PAGAR,
  CAMPOS_PRINCIPAIS_FORNECEDOR,
  CAMPOS_PRINCIPAIS_NOTA_FISCAL,
} from "./campos.js";
import {
  clientesSacados,
  colunasPrincipais,
  date,
  id,
  idPesquisaQuery,
  listagemFinanceiro,
  naLista,
  paginacaoFinanceiro,
  paginaQuery,
  paginarLocalmente,
  principais,
  recortar,
  removerCampos,
  SAIDA_PAGINADA_LOCAL,
  type SuperlogicaToolSpec,
  saidaFinanceiro,
  selecionarCampos,
  statusTexto,
  toSuperlogicaDate,
} from "./comum.js";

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

/**
 * /notafiscal filtra o status por número (0 emitidas, -1 canceladas), segundo a coleção Postman da
 * Superlógica. Os nomes viram o número; outro texto vai como veio, para não quebrar chamadas antigas.
 */
export function statusDaNota(status: unknown): string | number | undefined {
  if (status === "emitidas") return 0;
  if (status === "canceladas") return -1;
  return status as string | undefined;
}

const CLIENTES_POR_SITUACAO: SuperlogicaToolSpec = {
  name: "listar_clientes_por_situacao",
  title: "Listar clientes inadimplentes ou em dia numa data",
  description:
    "Lista os clientes do financeiro inadimplentes ou em dia na data posicaoEm (DD/MM/AAAA ou AAAA-MM-DD; padrão: hoje). situacao troca a rota da API: inadimplentes trazem as cobranças em aberto em recebimento; adimplentes, só o cadastro. Nas duas, clientes restringe aos id_sacado_sac de listar_clientes_financeiro. Sem total. Só os atrasos de hoje, de todos os clientes: prefira listar_inadimplencia.",
  outputShape: saidaFinanceiro(
    "Clientes: id_sacado_sac, st_nome_sac e contatos; inadimplentes com as cobranças em recebimento.",
  ),
  api: "financeiro",
  path: "/clientes/inadimplencia",
  pathFor: (a) => (a.situacao === "adimplentes" ? "/clientes/adimplentes" : "/clientes/inadimplencia"),
  inputShape: {
    situacao: z.enum(["inadimplentes", "adimplentes"]).describe("Inadimplentes ou em dia."),
    posicaoEm: date("Data de referência.").optional(),
    clientes: clientesSacados,
    ...listagemFinanceiro,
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

export const FERRAMENTAS_FINANCEIRO: SuperlogicaToolSpec[] = [
  {
    name: "listar_inadimplencia",
    title: "Listar inadimplência",
    description:
      "Lista os devedores na data de hoje do ERP, cada um com as cobranças em atraso em recebimento, só nas colunas principais; apenasColunasPrincipais=false traz todas. Não aceita data nem filtro de cliente e não informa total: avance pagina até vir vazia. Para outra data, clientes em dia ou só alguns clientes, use listar_clientes_por_situacao; para achar um cliente, listar_clientes_financeiro.",
    outputShape: saidaFinanceiro("Devedores, com as cobranças em atraso em recebimento."),
    api: "financeiro",
    path: "/inadimplencia",
    inputShape: {
      ...colunasPrincipais,
      ...paginacaoFinanceiro,
    },
    toQuery: (a) => ({
      apenasColunasPrincipais: principais(a),
      // Sem pagina, a API Financeiro devolve a lista inteira: vai sempre, padrão 1 com 50.
      ...paginaQuery(a),
    }),
  },
  {
    name: "consultar_extrato_caixa",
    title: "Consultar extrato do caixa",
    description:
      "Lista os lançamentos do caixa entre dataInicio e dataFim (DD/MM/AAAA ou AAAA-MM-DD), de todas as contas ou só da idConta de listar_contas_bancarias; tipo separa créditos e débitos. A API devolve o período inteiro e o conector pagina (itensPorPagina, com total e totalDePaginas): prefira períodos curtos. Saldo atual: consultar_saldo_caixa; totais por mês: calcular_fluxo_caixa; por categoria: calcular_dre.",
    api: "financeiro",
    path: "/caixa",
    outputShape: SAIDA_PAGINADA_LOCAL,
    inputShape: {
      dataInicio: date("Início."),
      dataFim: date("Fim."),
      idConta: id("ID da conta (listar_contas_bancarias).").optional(),
      tipo: z.enum(["todos", "creditos", "debitos"]).optional().describe("Padrão: todos."),
      pagina: z.number().int().min(1).optional().describe("Página (desde 1)."),
      itensPorPagina: z
        .number()
        .int()
        .min(1)
        .max(300)
        .optional()
        .describe("Itens por página no conector (padrão: 100)."),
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
    description:
      "Consulta o saldo atual, lido na hora, do caixa geral (sem idConta) ou de uma conta (idConta, de listar_contas_bancarias). Não mostra movimentos: para eles, use consultar_extrato_caixa; para a evolução num período, calcular_fluxo_caixa.",
    api: "financeiro",
    path: "/caixa/saldo",
    outputShape: saidaFinanceiro("Saldo: saldo, id_conta_cb e dt_ordenacao (data da posição)."),
    inputShape: {
      idConta: id("ID da conta (padrão: geral).").optional(),
    },
    toQuery: (a) => ({ idConta: a.idConta as number | undefined }),
  },
  {
    name: "listar_contas_bancarias",
    title: "Listar contas bancárias",
    description:
      "Lista todas as contas bancárias e de caixa do financeiro com seus IDs, numa só resposta e sem parâmetros. Use os IDs em consultar_saldo_caixa, consultar_extrato_caixa e calcular_fluxo_caixa; para categorias contábeis, use listar_plano_de_contas.",
    outputShape: saidaFinanceiro("Contas bancárias e de caixa."),
    api: "financeiro",
    path: "/contabancos",
    inputShape: {},
  },
  {
    name: "listar_cobrancas_financeiro",
    title: "Listar cobranças do financeiro",
    description:
      "Lista as cobranças do financeiro com liquidação, crédito e link de segunda via; completo=true traz o resto, nunca tokens, cartão ou Pix. dataInicio e dataFim (DD/MM/AAAA ou AAAA-MM-DD) filtram o vencimento, ou o crédito com porDataDeCredito=true; sem datas, vale o mês atual. status, clientes (id_sacado_sac) e idConta vão juntos à API, e não há total. Para boletos de aluguel, use listar_cobrancas; para receitas avulsas, listar_receitas_avulsas.",
    outputShape: saidaFinanceiro(
      "Cobranças: id_recebimento_recb, id_sacado_sac, dt_vencimento_recb, vl_total_recb, fl_status_recb, link_2via.",
    ),
    api: "financeiro",
    path: "/cobranca",
    inputShape: {
      status: z.enum(["pendentes", "liquidadas", "canceladas"]).optional().describe("Status das cobranças."),
      dataInicio: date("Início.").optional(),
      dataFim: date("Fim.").optional(),
      porDataDeCredito: z.boolean().optional().describe("Período pela data de crédito (padrão: vencimento)."),
      clientes: clientesSacados,
      idConta: id("ID da conta (listar_contas_bancarias).").optional(),
      ...listagemFinanceiro,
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
    transform: (data, a) =>
      recortar(CAMPOS_PRINCIPAIS_COBRANCA_FINANCEIRO)(removerCampos(data, CAMPOS_DE_PAGAMENTO), a),
  },
  {
    name: "listar_contas_a_pagar",
    title: "Listar contas a pagar",
    description:
      "Lista as contas a pagar da própria imobiliária a fornecedores, com as colunas principais; completo=true traz as demais, nunca tokens, cartão ou Pix. status vira o flstatus que a rota de fato lê (todas é o padrão). A API não diz qual data dataInicio e dataFim filtram: confira dt_vencimento_mov. Não há total nem ordem. Para despesas lançadas em contratos, use listar_despesas_contrato; em imóveis vagos, listar_despesas_imoveis_vagos.",
    outputShape: saidaFinanceiro(
      "Contas: id_favorecido_fav, fornecedor_formatado, dt_vencimento_mov, vl_valor_mov, fl_status_mov, st_forma_pag.",
    ),
    api: "financeiro",
    path: "/despesas",
    inputShape: {
      status: z.enum(["pendentes", "liquidadas", "todas"]).optional().describe("Padrão: todas."),
      dataInicio: date("Início.").optional(),
      dataFim: date("Fim.").optional(),
      ...listagemFinanceiro,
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
      "Sem id, lista os planos de contas do financeiro (id_planoconta_plc e nome); com id, lista as contas de receita e despesa desse plano (código st_conta_cont e descrição). Vem numa só resposta, sem paginação. Para centros de custo, use listar_centros_custo; para o DRE já calculado, calcular_dre.",
    outputShape: saidaFinanceiro(
      "Planos (id_planoconta_plc, st_nome_plc) ou contas (st_conta_cont, st_descricao_cont).",
    ),
    api: "financeiro",
    path: "/planocontas",
    inputShape: { id: id("id_planoconta_plc; sem ele, vêm os planos.").optional() },
    toQuery: (a) => ({ id: a.id as number | undefined }),
  },
  {
    name: "listar_centros_custo",
    title: "Listar centros de custo",
    description:
      "Lista os centros de custo gerenciais do financeiro numa só resposta, sem paginação: sem filtro vêm todos, pesquisa busca pelo nome e id devolve um só. Para as contas contábeis de receita e despesa, use listar_plano_de_contas.",
    outputShape: saidaFinanceiro("Centros de custo."),
    api: "financeiro",
    path: "/centrocustos",
    inputShape: {
      id: id("ID de um centro de custo.").optional(),
      pesquisa: z.string().min(1).max(200).optional().describe("Nome do centro de custo."),
    },
    toQuery: (a) => ({ id: a.id as number | undefined, pesquisa: a.pesquisa as string | undefined }),
  },
  {
    name: "listar_fornecedores",
    title: "Listar fornecedores",
    description:
      "Lista os fornecedores do financeiro com as colunas principais; completo=true traz todas. id e pesquisa filtram na API antes da paginação; pesquisa usa campo:valor, com nome, fantasia, razao ou email (ex.: nome:Silva). O id_favorecido_fav é o mesmo de listar_contas_a_pagar. Não há total nem ordem garantida. Para inquilinos e proprietários, use listar_pessoas; para o que a imobiliária deve a eles, listar_contas_a_pagar.",
    outputShape: saidaFinanceiro(
      "Fornecedores: id_favorecido_fav, st_nome_fav, st_fantasia_fav, st_telefone_fav, st_email_fav, id_forma_pag.",
    ),
    api: "financeiro",
    path: "/fornecedores",
    inputShape: {
      id: id("ID do fornecedor (id_favorecido_fav).").optional(),
      pesquisa: z.string().min(1).max(200).optional().describe("Busca, ex.: nome:Silva."),
      ...listagemFinanceiro,
    },
    toQuery: idPesquisaQuery,
    transform: recortar(CAMPOS_PRINCIPAIS_FORNECEDOR),
  },
  {
    name: "listar_clientes_financeiro",
    title: "Listar clientes do financeiro",
    description:
      "Lista os clientes do financeiro (sacados) com as colunas principais; completo=true traz o resto. id_sacado_sac é o ID dos filtros clientes do financeiro. A API documenta pesquisa como busca por CPF/CNPJ; pelo nome, listar_pessoas traz o id_sacado_sac. Sem total nem ordem garantida. Situação de pagamento: listar_clientes_por_situacao.",
    outputShape: saidaFinanceiro(
      "Clientes: id_sacado_sac, st_nome_sac, st_telefone_sac, st_email_sac, st_diavencimento_sac, st_nomestatus_sac.",
    ),
    api: "financeiro",
    path: "/clientes",
    inputShape: {
      id: id("ID do cliente (id_sacado_sac).").optional(),
      pesquisa: z.string().min(1).max(200).optional().describe("CPF/CNPJ só com números."),
      ...listagemFinanceiro,
    },
    toQuery: idPesquisaQuery,
    transform: recortar(CAMPOS_PRINCIPAIS_CLIENTE),
  },
  CLIENTES_POR_SITUACAO,
  {
    name: "listar_receitas_avulsas",
    title: "Listar receitas avulsas (composições)",
    description:
      "Lista as receitas avulsas (composições) do financeiro, como taxas e serviços: produto, valor, mês, vencimento e status. clientes restringe aos id_sacado_sac (sem ele, todos); apenasForaDeCobranca=true deixa as que ainda não viraram cobrança. Sem total. Não serve para boletos: use listar_cobrancas_financeiro ou, de aluguel, listar_cobrancas.",
    outputShape: saidaFinanceiro(
      "Composições: id_composicao_comp, id_sacado_sac, st_descricao_prd, st_valor_comp, st_mesano_comp, fl_status_comp.",
    ),
    api: "financeiro",
    path: "/composicao",
    inputShape: {
      apenasForaDeCobranca: z.boolean().optional().describe("Só as fora de cobrança."),
      clientes: clientesSacados,
      ...listagemFinanceiro,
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
      "Lista as NFS-e pela data de emissão, sempre sem o XML. status separa emitidas de canceladas; clientes restringe aos id_sacado_sac de listar_clientes_financeiro (sem ele, todos). Só consulta: não emite nota, e não informa total. Para a cobrança ligada à nota, use listar_cobrancas_financeiro; para receitas ainda sem cobrança, listar_receitas_avulsas.",
    outputShape: saidaFinanceiro(
      "Notas: id_nota_not, st_numero_not, dt_emissao_not, vl_valor_not, fl_status_not, st_urlnfse_not, id_recebimento_recb.",
    ),
    api: "financeiro",
    path: "/notafiscal",
    inputShape: {
      dataInicio: date("Emissão de.").optional(),
      dataFim: date("Emissão até.").optional(),
      status: statusTexto("emitidas ou canceladas."),
      clientes: clientesSacados,
      ...listagemFinanceiro,
    },
    toQuery: (a) => ({
      dtInicio: toSuperlogicaDate(a.dataInicio),
      dtFim: toSuperlogicaDate(a.dataFim),
      status: statusDaNota(a.status),
      CLIENTES: (a.clientes as number[] | undefined)?.join(","),
      ...paginaQuery(a),
    }),
    transform: (data, a) => recortar(CAMPOS_PRINCIPAIS_NOTA_FISCAL)(removerCampos(data, /xml/i), a),
  },
  {
    name: "listar_formas_pagamento",
    title: "Listar formas de pagamento",
    description:
      "Lista as formas de pagamento do financeiro (id_forma_pag e nome) numa só resposta, sem parâmetros. Use só para traduzir o id_forma_pag que aparece em listar_contas_a_pagar, listar_cobrancas_financeiro e listar_fornecedores.",
    outputShape: saidaFinanceiro("Formas: id_forma_pag e nome."),
    api: "financeiro",
    path: "/formasdepagamento",
    inputShape: {},
  },
];
