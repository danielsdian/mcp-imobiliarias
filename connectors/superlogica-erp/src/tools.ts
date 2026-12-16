// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Definição das ferramentas MCP de leitura (as de escrita ficam em escrita/). Mapeiam 1:1 para
 * rotas GET da API Superlógica Imobiliárias ou da API Financeiro (mesmos tokens).
 */

import type { ToolDefinition } from "@mcp-imobiliarias/core/tool.js";
import type { FinanceiroPath, QueryParams, ReadOnlyPath, SuperlogicaClient } from "./client.js";
import type { SuperlogicaToolSpec } from "./ferramentas/comum.js";
import { FERRAMENTAS_FINANCEIRO } from "./ferramentas/financeiro.js";
import { FERRAMENTAS_IMOBILIARIA } from "./ferramentas/imobiliaria.js";

export * from "./ferramentas/campos.js";
export {
  dataValida,
  filtrarPor,
  naLista,
  ocultarCampos,
  PAGINACAO_LOCAL_FIELDS,
  paginarLocalmente,
  removerCampos,
  SAIDA_FINANCEIRO,
  SAIDA_IMOBILIARIA,
  SAIDA_PAGINADA_LOCAL,
  type SuperlogicaToolSpec,
  selecionarCampos,
  toSuperlogicaDate,
} from "./ferramentas/comum.js";

export const SUPERLOGICA_TOOLS: SuperlogicaToolSpec[] = [...FERRAMENTAS_IMOBILIARIA, ...FERRAMENTAS_FINANCEIRO];

export function superlogicaTools(client: SuperlogicaClient): ToolDefinition[] {
  return SUPERLOGICA_TOOLS.map((spec) => ({
    name: spec.name,
    title: spec.title,
    description: spec.description,
    inputShape: spec.inputShape,
    ...(spec.outputShape ? { outputShape: spec.outputShape } : {}),
    run: async (args) => {
      const query = spec.toQuery ? spec.toQuery(args) : (args as QueryParams);
      const path = spec.pathFor ? spec.pathFor(args) : spec.path;
      const data =
        spec.api === "financeiro"
          ? await client.getFinanceiro(path as FinanceiroPath, query)
          : await client.get(path as ReadOnlyPath, query);
      return spec.transform ? spec.transform(data, args) : data;
    },
  }));
}
