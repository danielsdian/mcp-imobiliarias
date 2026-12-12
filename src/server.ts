/**
 * Fábrica do servidor MCP, independente de transporte.
 *
 * Fase 1: src/index.ts conecta este servidor via stdio (Claude Desktop).
 * Fase 2: um entrypoint HTTP (Streamable HTTP + OAuth) poderá reutilizar
 * createServer() sem alterar as ferramentas. O servidor não guarda estado nem
 * dados do ERP: cada chamada vai direto à API e a resposta só passa por ele.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { SuperlogicaClient } from "./client.js";
import type { Config } from "./config.js";
import { maskDocumentsInText, maskSensitive } from "./mask.js";
import { TOOLS, type ToolDefinition } from "./tools.js";

export const SERVER_NAME = "superlogica-imobiliarias";
export const SERVER_VERSION = "0.1.0";

export function formatResult(data: unknown, config: Pick<Config, "maskSensitive" | "maxResponseChars">): string {
  const safe = config.maskSensitive ? maskSensitive(data) : data;
  const text = JSON.stringify(safe, null, 2);
  if (text.length <= config.maxResponseChars) return text;
  const count = Array.isArray(safe) ? ` (${safe.length} registros no total)` : "";
  return (
    text.slice(0, config.maxResponseChars) +
    `\n\n[Resposta truncada em ${config.maxResponseChars} caracteres${count}. ` +
    "Refine os filtros ou use os parâmetros pagina/itensPorPagina.]"
  );
}

export function makeHandler(tool: ToolDefinition, client: SuperlogicaClient, config: Config) {
  return async (args: Record<string, unknown>): Promise<CallToolResult> => {
    try {
      const query = tool.toQuery ? tool.toQuery(args) : (args as Record<string, never>);
      const data = await client.get(tool.path, query);
      return { content: [{ type: "text", text: formatResult(data, config) }] };
    } catch (err) {
      const message = (err as Error).message ?? String(err);
      return {
        isError: true,
        content: [{ type: "text", text: config.maskSensitive ? maskDocumentsInText(message) : message }],
      };
    }
  };
}

export function createServer(config: Config, client = new SuperlogicaClient(config)): McpServer {
  const server = new McpServer(
    { name: SERVER_NAME, version: SERVER_VERSION },
    {
      instructions:
        "Acesso somente leitura ao ERP Superlógica Imobiliárias (contratos, imóveis, encargos/IPTU, " +
        "manutenções, vistorias e despesas). CPF/CNPJ e dados bancários são mascarados. " +
        "Cobranças, repasses e extratos não estão disponíveis na API pública.",
    },
  );

  for (const tool of TOOLS) {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: tool.inputShape,
        annotations: {
          title: tool.title,
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: true,
        },
      },
      makeHandler(tool, client, config) as never,
    );
  }

  return server;
}
