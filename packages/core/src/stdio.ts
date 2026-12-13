// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Inicialização em stdio, usada pelos entrypoints dos conectores Node.
 * Em stdio, stdout é o canal do protocolo MCP: logs vão sempre para stderr.
 */

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { ConfigError } from "./config.js";
import { VERSION } from "./server.js";

export function runStdio(
  name: string,
  build: () => { server: McpServer; summary: string; modo?: string },
): void {
  (async () => {
    const { server, summary, modo } = build();
    await server.connect(new StdioServerTransport());
    console.error(`${name} v${VERSION} pronto (stdio, ${modo ?? "somente leitura"}). ${summary}`);
  })().catch((err) => {
    if (err instanceof ConfigError) {
      console.error(`[${name}] Erro de configuração: ${err.message}`);
    } else {
      console.error(`[${name}] Erro fatal:`, err);
    }
    process.exit(1);
  });
}
