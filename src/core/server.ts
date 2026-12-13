/**
 * Fábrica de servidor MCP compartilhada pelos três servidores (ERP, CRM, Google).
 * Independente de transporte: stdio hoje (src/core/stdio.ts), HTTP no futuro.
 * Toda resposta passa pela máscara LGPD e é truncada se for grande demais.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { CommonConfig } from "./config.js";
import { maskDocumentsInText, maskSensitive } from "./mask.js";
import type { ToolDefinition } from "./tool.js";

export const VERSION = "0.3.0";

export function formatResult(data: unknown, config: Pick<CommonConfig, "maskSensitive" | "maxResponseChars">): string {
  const safe = config.maskSensitive ? maskSensitive(data) : data;
  const text = JSON.stringify(safe, null, 2);
  if (text.length <= config.maxResponseChars) return text;
  const count = Array.isArray(safe) ? ` (${safe.length} registros no total)` : "";
  return (
    text.slice(0, config.maxResponseChars) +
    `\n\n[Resposta truncada em ${config.maxResponseChars} caracteres${count}. ` +
    "Refine os filtros ou use a paginação.]"
  );
}

export function makeHandler(tool: ToolDefinition, config: CommonConfig) {
  return async (args: Record<string, unknown>): Promise<CallToolResult> => {
    try {
      const data = await tool.run(args ?? {});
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

export interface ServerSpec {
  name: string;
  instructions: string;
  tools: ToolDefinition[];
}

export function createMcpServer(spec: ServerSpec, config: CommonConfig): McpServer {
  const server = new McpServer({ name: spec.name, version: VERSION }, { instructions: spec.instructions });

  for (const tool of spec.tools) {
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
      makeHandler(tool, config) as never,
    );
  }
  return server;
}
