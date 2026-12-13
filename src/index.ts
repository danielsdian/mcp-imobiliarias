#!/usr/bin/env node
/**
 * Entrypoint stdio (fase 1): usado pelo Claude Desktop rodando no computador do usuário.
 * Importante: em stdio, stdout é o canal do protocolo MCP. Logs vão para stderr.
 */

import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { ConfigError, loadConfig } from "./config.js";
import { createServer, SERVER_NAME, SERVER_VERSION } from "./server.js";

async function main(): Promise<void> {
  const config = loadConfig();
  const server = createServer(config);
  await server.connect(new StdioServerTransport());
  const fontes = [config.superlogica && "ERP", config.arbo?.imoveisToken && "CRM imóveis", config.arbo?.leadsToken && "CRM leads", config.google && "Google Contatos"].filter(Boolean);
  console.error(`${SERVER_NAME} v${SERVER_VERSION} pronto (stdio, somente leitura). Fontes: ${fontes.join(", ")}.`);
}

main().catch((err) => {
  if (err instanceof ConfigError) {
    console.error(`[${SERVER_NAME}] Erro de configuração: ${err.message}`);
  } else {
    console.error(`[${SERVER_NAME}] Erro fatal:`, err);
  }
  process.exit(1);
});
