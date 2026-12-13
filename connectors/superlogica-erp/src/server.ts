// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { FetchLike } from "@mcp-imobiliarias/core/http.js";
import { createMcpServer } from "@mcp-imobiliarias/core/server.js";
import { SuperlogicaClient } from "./client.js";
import type { ErpConfig } from "./config.js";
import { relatorioTools } from "./relatorios.js";
import { superlogicaTools } from "./tools.js";

export const ERP_SERVER_NAME = "superlogica-erp";

export function createErpServer(config: ErpConfig, fetchImpl?: FetchLike): McpServer {
  return createMcpServer(
    {
      name: ERP_SERVER_NAME,
      instructions:
        "Acesso somente leitura ao ERP Superlógica Imobiliárias: contratos, imóveis administrados, encargos/IPTU, " +
        "manutenções, vistorias, despesas, cobranças, repasses e cadastro de pessoas (proprietários, inquilinos, fiadores, " +
        "corretores), e ao financeiro (inadimplência, extrato e saldo do caixa, " +
        "contas bancárias, DRE e fluxo de caixa calculados). CPF/CNPJ e dados bancários são mascarados. O código do imóvel na imobiliária (ex.: " +
        "AP0038) é o campo st_identificador_imo. Respostas grandes são truncadas: filtre e pagine.",
      tools: toolsDoErp(new SuperlogicaClient(config, fetchImpl)),
    },
    config,
  );
}

/** Ferramentas de consulta (uma rota cada) e relatórios calculados pelo conector (várias rotas). */
function toolsDoErp(client: SuperlogicaClient) {
  return [...superlogicaTools(client), ...relatorioTools(client)];
}
