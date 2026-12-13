// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Fábrica de servidor MCP compartilhada pelos conectores Node.
 * Independente de transporte: stdio hoje (stdio.ts), HTTP no futuro.
 * Toda resposta passa pela máscara LGPD e é truncada se for grande demais.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { CommonConfig } from "./config.js";
import { maskDocumentsInText, maskSensitive } from "./mask.js";
import type { ToolDefinition } from "./tool.js";

export const VERSION = "0.4.0";

/**
 * Remove campos vazios (null, undefined, "", [] e {}) de forma recursiva.
 * As APIs da Superlógica devolvem dezenas de colunas vazias por registro; tirá-las
 * reduz muito o tamanho da resposta sem perder informação.
 */
export function compact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(compact).filter((v) => !isEmpty(v));
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      const c = compact(v);
      if (!isEmpty(c)) out[k] = c;
    }
    return out;
  }
  return value;
}

function isEmpty(v: unknown): boolean {
  if (v === null || v === undefined || v === "") return true;
  if (Array.isArray(v)) return v.length === 0;
  if (typeof v === "object") return Object.keys(v as object).length === 0;
  return false;
}

export function formatResult(data: unknown, config: Pick<CommonConfig, "maskSensitive" | "maxResponseChars">): string {
  const slim = compact(data);
  const safe = config.maskSensitive ? maskSensitive(slim) : slim;
  // JSON sem indentação: a indentação ocupava cerca de um terço da resposta.
  const text = JSON.stringify(safe);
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
          readOnlyHint: !tool.escrita,
          destructiveHint: tool.escrita?.destrutiva ?? false,
          idempotentHint: !tool.escrita,
          openWorldHint: true,
        },
      },
      makeHandler(tool, config) as never,
    );
  }
  return server;
}
