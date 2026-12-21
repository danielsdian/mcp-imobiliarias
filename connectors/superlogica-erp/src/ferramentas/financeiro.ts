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

const CLIENTES_POR_SITUACAO: SuperlogicaToolSpec = {
  name: "listar_clientes_por_situacao",
  title: "Listar clientes inadimplentes ou em dia numa data",
  description:
    "Lista os clientes do financeiro inadimplentes ou em dia numa data (padrão: hoje). Inadimplentes trazem as cobranças em aberto em recebimento; em dia trazem só o cadastro. clientes restringe aos id_sacado_sac de listar_clientes_financeiro. Vem só a página pedida (padrão 1, com 50), sem total. Para os atrasos de hoje, use listar_inadimplencia.",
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
      "Lista os devedores com cobranças vencidas na posição de hoje e os valores em atraso, só com as colunas principais (apenasColunasPrincipais=false traz todas). Vem só a página pedida (padrão 1, com 50), sem total. Para outra data ou clientes em dia, use listar_clientes_por_situacao; para achar um cliente, listar_clientes_financeiro.",
    outputShape: saidaFinanceiro("Devedores com os valores em atraso."),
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
      "Lista os lançamentos do caixa entre dataInicio e dataFim, de todas as contas ou de uma; tipo separa créditos e débitos. O conector pagina o período, com total e totalDePaginas. Saldo atual: consultar_saldo_caixa; totais por mês: calcular_fluxo_caixa.",
    api: "financeiro",
    path: "/caixa",
    outputShape: SAIDA_PAGINADA_LOCAL,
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
    description:
      "Consulta o saldo atual, lido na hora, do caixa geral (sem idConta) ou de uma conta (idConta, de listar_contas_bancarias). Não mostra movimentos: para eles, use consultar_extrato_caixa; para a evolução num período, calcular_fluxo_caixa.",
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
      "Lista as cobranças do módulo financeiro com as colunas principais, inclusive o link da segunda via; completo=true traz os demais campos, nunca os de pagamento. O período vale pelo vencimento ou, com porDataDeCredito=true, pelo crédito. Vem só a página pedida (padrão 1, com 50), sem total. Para boletos de aluguel, use listar_cobrancas.",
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
      "Lista as contas a pagar da imobiliária com as colunas principais; completo=true acrescenta os demais campos, nunca os de pagamento. Vem só a página pedida (padrão 1, com 50), sem total e sem ordem garantida. Para despesas de contratos ou de imóveis vagos, use listar_despesas_contrato ou listar_despesas_imoveis_vagos.",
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
    inputShape: { id: id("ID do plano.").optional() },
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
      pesquisa: z.string().min(1).max(200).optional().describe("Busca."),
    },
    toQuery: (a) => ({ id: a.id as number | undefined, pesquisa: a.pesquisa as string | undefined }),
  },
  {
    name: "listar_fornecedores",
    title: "Listar fornecedores",
    description:
      "Lista os fornecedores do financeiro com as colunas principais; completo=true traz os demais campos. id_favorecido_fav é o mesmo ID das contas de listar_contas_a_pagar. pesquisa busca por nome ou fantasia, e id filtra um fornecedor. Vem só a página pedida (padrão 1, com 50), sem total. Para o cadastro de pessoas do ERP, use listar_pessoas.",
    outputShape: saidaFinanceiro(
      "Fornecedores: id_favorecido_fav, st_nome_fav, st_fantasia_fav, st_telefone_fav, st_email_fav, id_forma_pag.",
    ),
    api: "financeiro",
    path: "/fornecedores",
    inputShape: {
      id: id("ID do fornecedor (id_favorecido_fav).").optional(),
      pesquisa: z.string().min(1).max(200).optional().describe("Nome ou fantasia."),
      ...listagemFinanceiro,
    },
    toQuery: idPesquisaQuery,
    transform: recortar(CAMPOS_PRINCIPAIS_FORNECEDOR),
  },
  {
    name: "listar_clientes_financeiro",
    title: "Listar clientes do financeiro",
    description:
      "Lista os clientes do financeiro (sacados) com as colunas principais; completo=true traz os demais campos. pesquisa busca por nome, e-mail ou telefone, e id filtra um cliente. Vem só a página pedida (padrão 1, com 50), sem total. Para a situação de pagamento, use listar_clientes_por_situacao ou listar_inadimplencia.",
    outputShape: saidaFinanceiro(
      "Clientes: id_sacado_sac, st_nome_sac, st_telefone_sac, st_email_sac, st_diavencimento_sac, st_nomestatus_sac.",
    ),
    api: "financeiro",
    path: "/clientes",
    inputShape: {
      id: id("ID do cliente (id_sacado_sac).").optional(),
      pesquisa: z.string().min(1).max(200).optional().describe("Nome, e-mail ou telefone."),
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
      "Lista as receitas avulsas (composições) de clientes do financeiro, como taxas e serviços, com produto, valor, mês, vencimento e status. apenasForaDeCobranca=true deixa só as que ainda não entraram em cobrança. Cobranças já geradas: listar_cobrancas_financeiro; boletos de aluguel: listar_cobrancas.",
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
      "Lista as NFS-e emitidas no período, de todos ou dos clientes pedidos, com as colunas principais; completo=true traz os demais campos da nota, sempre sem o XML. Vem só a página pedida (padrão 1, com 50), sem total. Para a cobrança de uma nota, use listar_cobrancas_financeiro.",
    outputShape: saidaFinanceiro(
      "Notas: id_nota_not, st_numero_not, dt_emissao_not, vl_valor_not, fl_status_not, st_urlnfse_not, id_recebimento_recb.",
    ),
    api: "financeiro",
    path: "/notafiscal",
    inputShape: {
      dataInicio: date("Emissão de.").optional(),
      dataFim: date("Emissão até.").optional(),
      status: statusTexto("Status das notas."),
      clientes: clientesSacados,
      ...listagemFinanceiro,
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
      "Lista as formas de pagamento do financeiro (id_forma_pag e nome) numa só resposta, sem parâmetros. Use só para traduzir o id_forma_pag que aparece em listar_contas_a_pagar, listar_cobrancas_financeiro e listar_fornecedores.",
    outputShape: saidaFinanceiro("Formas: id_forma_pag e nome."),
    api: "financeiro",
    path: "/formasdepagamento",
    inputShape: {},
  },
];
