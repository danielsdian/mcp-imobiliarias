// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { FetchLike } from "@mcp-imobiliarias/core/http.js";
import { createMcpServer } from "@mcp-imobiliarias/core/server.js";
import { SuperlogicaClient } from "./client.js";
import type { ErpConfig } from "./config.js";
import { resumoTools } from "./resumos.js";
import { superlogicaTools } from "./tools.js";

export const ERP_SERVER_NAME = "superlogica-erp";

export function createErpServer(config: ErpConfig, fetchImpl?: FetchLike): McpServer {
  const client = new SuperlogicaClient(config, fetchImpl);
  return createMcpServer(
    {
      name: ERP_SERVER_NAME,
      instructions:
        "Acesso somente leitura ao ERP Superlógica Imobiliárias: contratos, imóveis administrados, encargos/IPTU, " +
        "manutenções, vistorias, despesas, cobranças, repasses e cadastro de pessoas (proprietários, inquilinos, fiadores, " +
        "corretores), e ao financeiro (inadimplência, cobranças, contas a pagar, caixa, plano de contas, fornecedores, " +
        "clientes e notas fiscais). Para uma visão geral de um imóvel ou de uma pessoa, comece por situacao_imovel ou " +
        "situacao_pessoa. CPF/CNPJ e dados bancários são mascarados. O código do imóvel na imobiliária (ex.: " +
        "AP0038) é o campo st_identificador_imo. Respostas grandes são truncadas: filtre e pagine.",
      tools: [...superlogicaTools(client), ...resumoTools(client, config.baseUrl)],
    },
    config,
  );
}
