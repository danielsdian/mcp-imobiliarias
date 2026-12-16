// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Fábrica de servidor MCP compartilhada pelos conectores Node.
 * Independente de transporte: stdio (stdio.ts) ou HTTP (http-server.ts), escolhido em entrada.ts.
 * Toda resposta passa pela máscara LGPD e é truncada se for grande demais.
 */

import type { CallToolResult } from "@modelcontextprotocol/server";
import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { CommonConfig } from "./config.js";
import { maskDocumentsInText, maskSensitive } from "./mask.js";
import { READ_ONLY_ANNOTATIONS, type ToolDefinition } from "./tool.js";

export const VERSION = "0.6.0"; // x-release-please-version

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

/** Lista de registros da resposta: a própria resposta ou o campo data/itens dela. */
function listaDe(value: unknown): { lista: unknown[]; montar: (parte: unknown[]) => unknown } | undefined {
  if (Array.isArray(value)) return { lista: value, montar: (parte) => parte };
  if (value !== null && typeof value === "object") {
    for (const campo of ["data", "itens"]) {
      const lista = (value as Record<string, unknown>)[campo];
      if (Array.isArray(lista)) return { lista, montar: (parte) => ({ ...(value as object), [campo]: parte }) };
    }
  }
  return undefined;
}

export function sanitizeResult(data: unknown, config: Pick<CommonConfig, "maskSensitive">): unknown {
  const slim = compact(data);
  return config.maskSensitive ? maskSensitive(slim) : slim;
}

export function formatResult(data: unknown, config: Pick<CommonConfig, "maskSensitive" | "maxResponseChars">): string {
  const safe = sanitizeResult(data, config);
  // JSON sem indentação: a indentação ocupava cerca de um terço da resposta.
  const text = JSON.stringify(safe);
  if (text.length <= config.maxResponseChars) return text;
  const aviso = (detalhe: string) =>
    `\n[Resposta truncada em ${config.maxResponseChars} caracteres${detalhe}. Refine os filtros ou pagine.]`;
  // Numa lista, corta em registros inteiros: JSON válido e sem meio registro gasto à toa.
  const l = listaDe(safe);
  if (l) {
    const base = JSON.stringify(l.montar([])).length;
    let usado = base;
    let n = 0;
    for (const item of l.lista) {
      usado += JSON.stringify(item).length + 1;
      if (usado > config.maxResponseChars) break;
      n++;
    }
    if (n > 0) return JSON.stringify(l.montar(l.lista.slice(0, n))) + aviso(`: ${n} de ${l.lista.length} registros`);
  }
  return text.slice(0, config.maxResponseChars) + aviso("");
}

const MAIOR_INTEIRO = Number.MAX_SAFE_INTEGER;

/**
 * Tira da listagem de ferramentas o que só gasta tokens do modelo: "$schema", os limites de
 * inteiro seguro que o zod acrescenta a todo .int(), o título repetido nas anotações e
 * execution.taskSupport "forbidden" (o padrão do protocolo). A validação continua no zod.
 */
export function enxugarEsquema(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(enxugarEsquema);
  if (value === null || typeof value !== "object") return value;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) {
    if (k === "$schema") continue;
    if ((k === "maximum" && v === MAIOR_INTEIRO) || (k === "minimum" && v === -MAIOR_INTEIRO)) continue;
    out[k] = enxugarEsquema(v);
  }
  return out;
}

interface FerramentaListada {
  title?: string;
  inputSchema?: unknown;
  outputSchema?: unknown;
  annotations?: Record<string, unknown>;
  execution?: { taskSupport?: string };
  [k: string]: unknown;
}

export function enxugarFerramenta(tool: FerramentaListada): FerramentaListada {
  const { execution, annotations, inputSchema, outputSchema, ...resto } = tool;
  const out: FerramentaListada = { ...resto, inputSchema: enxugarEsquema(inputSchema) };
  if (outputSchema !== undefined) out.outputSchema = enxugarEsquema(outputSchema);
  if (annotations) {
    const { title, ...dicas } = annotations;
    out.annotations = title === undefined || title === tool.title ? dicas : annotations;
  }
  if (execution && execution.taskSupport !== "forbidden") out.execution = execution;
  return out;
}

/**
 * Middleware do tools/list (API use() do SDK 2.x) que aplica enxugarFerramenta.
 * As ferramentas de escrita também passam por aqui.
 */
function enxugarListagem(server: McpServer): void {
  server.server.use("tools/list", async (request, ctx, next) => {
    const result = (await next(request, ctx)) as { tools?: FerramentaListada[] };
    return Array.isArray(result.tools) ? { ...result, tools: result.tools.map(enxugarFerramenta) } : result;
  });
}

function toStructuredContent(safe: unknown): Record<string, unknown> {
  if (Array.isArray(safe)) return { itens: safe };
  if (safe !== null && typeof safe === "object") return safe as Record<string, unknown>;
  return { resultado: safe };
}

export function makeHandler(tool: ToolDefinition, config: CommonConfig) {
  return async (args: Record<string, unknown>): Promise<CallToolResult> => {
    try {
      const data = await tool.run(args ?? {});
      const safe = sanitizeResult(data, config);
      const text = formatResult(data, config);
      return tool.outputShape
        ? { content: [{ type: "text", text }], structuredContent: toStructuredContent(safe) }
        : { content: [{ type: "text", text }] };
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
        inputSchema: z.object(tool.inputShape),
        ...(tool.outputShape ? { outputSchema: z.object(tool.outputShape) } : {}),
        // Sem annotations, somente leitura; as de escrita (ERP e Google Contatos) declaram as suas.
        annotations: {
          ...(tool.annotations ?? READ_ONLY_ANNOTATIONS),
          openWorldHint: true,
        },
      },
      makeHandler(tool, config) as never,
    );
  }
  enxugarListagem(server);
  return server;
}
