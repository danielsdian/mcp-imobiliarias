// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Inicialização em stdio, usada pelos entrypoints dos conectores Node.
 * Em stdio, stdout é o canal do protocolo MCP: logs vão sempre para stderr.
 */

import type { McpServer } from "@modelcontextprotocol/server";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { ConfigError } from "./config.js";
import { VERSION } from "./server.js";

export function runStdio(name: string, build: () => { server: McpServer; summary: string; versao?: string }): void {
  (async () => {
    const { server, summary, versao } = build();
    await server.connect(new StdioServerTransport());
    console.error(`${name} v${versao ?? VERSION} pronto (stdio). ${summary}`);
  })().catch((err) => {
    if (err instanceof ConfigError) {
      console.error(`[${name}] Erro de configuração: ${err.message}`);
    } else {
      console.error(`[${name}] Erro fatal:`, err);
    }
    process.exit(1);
  });
}
