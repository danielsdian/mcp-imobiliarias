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
  paginaQuery,
  paginarLocalmente,
  pagination,
  principais,
  recortar,
  removerCampos,
  type SuperlogicaToolSpec,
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
    "Clientes do financeiro inadimplentes (com cobranças em aberto) ou em dia numa data (padrão: hoje), " +
    "paginados (50/página; completo=true traz tudo) e com CPF/CNPJ e RG mascarados. Para ranking de atraso, use listar_inadimplencia.",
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
      "Lista devedores com cobranças vencidas na posição atual (valor, multa, juros e link da segunda via), com paginação até 500/página; apenasColunasPrincipais=false traz todos os campos. Prefira listar_clientes_por_situacao para a posição numa data ou listar_cobrancas_financeiro para cobranças detalhadas.",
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
      "Lançamentos do caixa entre dataInicio e dataFim, de todas as contas ou de uma (idConta); tipo separa créditos e débitos. Devolve itens, total e páginas calculadas pelo conector (padrão 100/página, máx. 300). Use consultar_saldo_caixa para saldo atual e listar_contas_a_pagar para despesas específicas.",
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
    description:
      "Saldo atual, lido na hora, do caixa geral (sem idConta) ou de uma conta (idConta, de listar_contas_bancarias). Não mostra movimentos: para eles, use consultar_extrato_caixa; para análise por período, calcular_fluxo_caixa.",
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
      "Lista todas as contas bancárias e de caixa do financeiro com seus IDs, de uma vez e sem parâmetros. Use os IDs em consultar_saldo_caixa, consultar_extrato_caixa e calcular_fluxo_caixa; para categorias, use listar_plano_de_contas.",
    api: "financeiro",
    path: "/contabancos",
    inputShape: {},
  },
  {
    name: "listar_cobrancas_financeiro",
    title: "Listar cobranças do financeiro",
    description:
      "Lista as cobranças do módulo financeiro (taxas e outras receitas) com cliente, vencimento, valores, status e link da segunda via; completo=true traz o resto, sem dados de pagamento. O período vale pelo vencimento ou, com porDataDeCredito=true, pelo crédito. Boletos de aluguel: listar_cobrancas; itens ainda sem cobrança: listar_receitas_avulsas.",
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
      "Contas a pagar do financeiro (fornecedor, valor, categoria e forma de pagamento); status (padrão todas) e período se somam. 50/página (máx. 200); completo=true traz todos os campos sem mudar a paginação. Prefira esta ao extrato do caixa para despesas; despesas de contrato: listar_despesas_contrato.",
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
      "Lista plano de contas (categorias de receita/despesa): sem id lista os planos; com id lista as contas do plano. Para centros de custo, use listar_centros_custo.",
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
      "Fornecedores do financeiro com contatos e id_favorecido_fav, para cruzar com listar_contas_a_pagar; pesquisa busca nome ou fantasia e id traz um só. 50/página (máx. 200); completo=true traz tudo. Para cadastro geral de pessoas, use listar_pessoas.",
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
      "Clientes do financeiro (sacados) com contatos e id_sacado_sac, para cruzar com listar_cobrancas_financeiro; pesquisa busca nome, e-mail ou telefone e id traz um só. 50/página (máx. 200); completo=true traz tudo. Adimplentes ou inadimplentes numa data: listar_clientes_por_situacao.",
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
      "Lista as NFS-e emitidas no período, de todos ou dos clientes pedidos, com número, valores, status, link e cobrança ligada, sempre sem o XML; completo=true traz o resto. Cobranças: listar_cobrancas_financeiro.",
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
    api: "financeiro",
    path: "/formasdepagamento",
    inputShape: {},
  },
];
