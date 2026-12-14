// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Relatórios calculados pelo conector: DRE (Demonstrativo de Receitas e Despesas) e fluxo de caixa.
 *
 * O relatório 111A da API Financeiro (o DRE da Superlógica) volta vazio, então o conector monta o
 * resultado a partir dos lançamentos (/caixa, /cobranca, /despesas e /planocontas), tudo por GET em
 * rotas fixas e sem guardar nada entre chamadas. O código está dividido em `relatorios/`:
 * `datas`, `coleta`, `fluxo`, `dre` e `ferramentas`. Este arquivo só reexporta a API pública.
 */

export { diaDaApi, diaDaEntrada, diaParaApi, fatiasMensais, valorNumerico, chavePeriodo } from "./relatorios/datas.js";
export type { Agrupamento, Dia } from "./relatorios/datas.js";
export { calcularFluxoCaixa } from "./relatorios/fluxo.js";
export type { FluxoOpcoes } from "./relatorios/fluxo.js";
export { apropriacoesDe, codigoNoNivel, contasDoPlano, montarDre } from "./relatorios/dre.js";
export type { Apropriacao, ContaPlano, LancamentoDre } from "./relatorios/dre.js";
export { RELATORIO_TOOL_NAMES, relatorioTools } from "./relatorios/ferramentas.js";
