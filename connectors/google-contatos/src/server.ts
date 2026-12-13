// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { FetchLike } from "@mcp-imobiliarias/core/http.js";
import { createMcpServer } from "@mcp-imobiliarias/core/server.js";
import { GoogleContactsClient } from "./client.js";
import type { GoogleServerConfig } from "./config.js";
import { googleContactsTools } from "./tools.js";

export const GOOGLE_SERVER_NAME = "google-contatos";

export function createGoogleServer(config: GoogleServerConfig, fetchImpl?: FetchLike): McpServer {
  return createMcpServer(
    {
      name: GOOGLE_SERVER_NAME,
      instructions:
        "Acesso somente leitura à agenda do Google Contatos, que também é a agenda do celular e do WhatsApp. Use para " +
        "achar telefone e e-mail de inquilinos, proprietários e fornecedores citados no ERP, e para comparar o cadastro " +
        "do ERP com a agenda (comparar_contatos_erp_google), que aponta o que falta ou está diferente no Google. " +
        "Nada é alterado. CPF/CNPJ em observações são mascarados.",
      tools: googleContactsTools(new GoogleContactsClient(config, fetchImpl)),
    },
    config,
  );
}
