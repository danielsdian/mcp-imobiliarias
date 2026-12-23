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

export const VERSION = "0.12.0"; // x-release-please-version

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

/**
 * Corta a resposta em maxResponseChars. Numa lista, em registros inteiros (JSON válido e sem meio
 * registro gasto à toa); o valor cortado também vira o structuredContent, para ele não passar do limite.
 */
export function limitarResultado(safe: unknown, maxResponseChars: number): { valor: unknown; aviso?: string } {
  const text = JSON.stringify(safe);
  if (text.length <= maxResponseChars) return { valor: safe };
  const aviso = (detalhe: string) =>
    `[Resposta truncada em ${maxResponseChars} caracteres${detalhe}. Refine os filtros ou pagine.]`;
  const l = listaDe(safe);
  if (l) {
    const base = JSON.stringify(l.montar([])).length;
    let usado = base;
    let n = 0;
    for (const item of l.lista) {
      usado += JSON.stringify(item).length + 1;
      if (usado > maxResponseChars) break;
      n++;
    }
    if (n > 0) return { valor: l.montar(l.lista.slice(0, n)), aviso: aviso(`: ${n} de ${l.lista.length} registros`) };
  }
  // Sem lista para cortar, o texto é cortado no meio e o valor segue inteiro.
  return { valor: safe, aviso: aviso("") };
}

function textoLimitado(safe: unknown, maxResponseChars: number): string {
  const { valor, aviso } = limitarResultado(safe, maxResponseChars);
  if (!aviso) return JSON.stringify(valor);
  const json = JSON.stringify(valor);
  return (valor === safe ? json.slice(0, maxResponseChars) : json) + `\n${aviso}`;
}

export function formatResult(data: unknown, config: Pick<CommonConfig, "maskSensitive" | "maxResponseChars">): string {
  // JSON sem indentação: a indentação ocupava cerca de um terço da resposta.
  return textoLimitado(sanitizeResult(data, config), config.maxResponseChars);
}

const MAIOR_INTEIRO = Number.MAX_SAFE_INTEGER;

/**
 * Tira da listagem de ferramentas o que só gasta tokens do modelo: "$schema", os limites de
 * inteiro seguro que o zod acrescenta a todo .int(), additionalProperties e propertyNames que só
 * repetem o padrão do JSON Schema, o título repetido nas anotações e
 * execution.taskSupport "forbidden" (o padrão do protocolo). A validação continua no zod.
 */
const vazio = (v: unknown) => v !== null && typeof v === "object" && Object.keys(v).length === 0;

export function enxugarEsquema(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(enxugarEsquema);
  if (value === null || typeof value !== "object") return value;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) {
    if (k === "$schema") continue;
    if ((k === "maximum" && v === MAIOR_INTEIRO) || (k === "minimum" && v === -MAIOR_INTEIRO)) continue;
    // {} e { type: "string" } já são o padrão do JSON Schema para um objeto: só gastam tokens.
    if (k === "additionalProperties" && vazio(v)) continue;
    if (k === "propertyNames" && JSON.stringify(v) === '{"type":"string"}') continue;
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

/** Aviso no structuredContent quando a API devolve algo fora do outputSchema (o texto segue inteiro). */
export const AVISO_FORA_DO_FORMATO = "A resposta da API veio fora do formato esperado: use o conteúdo em texto.";

/**
 * structuredContent da resposta, cortado como o texto. O SDK transforma em erro qualquer structuredContent
 * fora do outputSchema; por isso, se a API devolver um formato inesperado, vai só um aviso (o texto continua
 * com a resposta), desde que o esquema aceite.
 */
function conteudoEstruturado(
  outputShape: z.ZodRawShape,
  safe: unknown,
  config: Pick<CommonConfig, "maxResponseChars">,
): Record<string, unknown> {
  const { valor, aviso } = limitarResultado(safe, config.maxResponseChars);
  const base = toStructuredContent(valor);
  const conteudo = aviso && valor !== safe ? { ...base, aviso } : base;
  const esquema = z.looseObject(outputShape);
  if (esquema.safeParse(conteudo).success) return conteudo;
  const reserva = { aviso: AVISO_FORA_DO_FORMATO };
  return esquema.safeParse(reserva).success ? reserva : conteudo;
}

export function makeHandler(tool: ToolDefinition, config: CommonConfig) {
  return async (args: Record<string, unknown>): Promise<CallToolResult> => {
    try {
      const data = await tool.run(args ?? {});
      const safe = sanitizeResult(data, config);
      const text = textoLimitado(safe, config.maxResponseChars);
      if (!tool.outputShape) return { content: [{ type: "text", text }] };
      return {
        content: [{ type: "text", text }],
        structuredContent: conteudoEstruturado(tool.outputShape, safe, config),
      };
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
  /** Nome legível que o cliente mostra. MCP_NOME tem prioridade; sem os dois, vai `name`. */
  title?: string;
  /** Versão do conector, anunciada no handshake MCP (serverInfo.version). Sem ela, vai a do núcleo. */
  version?: string;
  instructions: string;
  tools: ToolDefinition[];
}

export function createMcpServer(spec: ServerSpec, config: CommonConfig): McpServer {
  // O Claude preenche o nome do conector a partir do handshake: vai o legível em name e title.
  const nome = config.nomeExibicao ?? spec.title ?? spec.name;
  const server = new McpServer(
    { name: nome, title: nome, version: spec.version ?? VERSION },
    { instructions: spec.instructions },
  );

  for (const tool of spec.tools) {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: z.object(tool.inputShape),
        // Objeto tolerante: o cliente MCP valida o structuredContent contra o outputSchema, e uma chave a
        // mais (aviso do corte, erro no corpo da API) não pode virar falha da chamada.
        ...(tool.outputShape ? { outputSchema: z.looseObject(tool.outputShape) } : {}),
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
