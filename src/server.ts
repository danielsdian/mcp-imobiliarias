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
import { ArboImoveisClient, ArboLeadsClient } from "./arbo.js";
import { arboImoveisTools, arboLeadsTools } from "./arbo-tools.js";
import { SuperlogicaClient } from "./client.js";
import type { Config } from "./config.js";
import { GoogleContactsClient } from "./google.js";
import { googleContactsTools } from "./google-tools.js";
import type { FetchLike } from "./http.js";
import { maskDocumentsInText, maskSensitive } from "./mask.js";
import { superlogicaTools, type ToolDefinition } from "./tools.js";

export const SERVER_NAME = "superlogica-imobiliarias";
export const SERVER_VERSION = "0.2.0";

export function formatResult(data: unknown, config: Pick<Config, "maskSensitive" | "maxResponseChars">): string {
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

export function makeHandler(tool: ToolDefinition, config: Config) {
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

/** Monta a lista de ferramentas só com as fontes que têm credenciais configuradas. */
export function buildTools(config: Config, fetchImpl?: FetchLike): ToolDefinition[] {
  const { timeoutMs } = config;
  const tools: ToolDefinition[] = [];
  if (config.superlogica) {
    tools.push(...superlogicaTools(new SuperlogicaClient({ ...config.superlogica, timeoutMs }, fetchImpl)));
  }
  if (config.arbo?.imoveisToken) {
    const { imoveisBaseUrl, imoveisToken } = config.arbo;
    tools.push(...arboImoveisTools(new ArboImoveisClient({ imoveisBaseUrl, token: imoveisToken, timeoutMs }, fetchImpl)));
  }
  if (config.arbo?.leadsToken) {
    const { leadsBaseUrl, leadsToken } = config.arbo;
    tools.push(...arboLeadsTools(new ArboLeadsClient({ leadsBaseUrl, token: leadsToken, timeoutMs }, fetchImpl)));
  }
  if (config.google) {
    tools.push(...googleContactsTools(new GoogleContactsClient({ ...config.google, timeoutMs }, fetchImpl)));
  }
  return tools;
}

export function createServer(config: Config, fetchImpl?: FetchLike): McpServer {
  const sources = [
    config.superlogica && "ERP Superlógica (contratos, imóveis, encargos/IPTU, manutenções, vistorias, despesas)",
    config.arbo?.imoveisToken && "CRM Arbo: imóveis com descrição completa e fotos, condomínios, proprietários",
    config.arbo?.leadsToken && "CRM Arbo: leads",
    config.google && "Google Contatos da conta compartilhada",
  ].filter(Boolean);

  const server = new McpServer(
    { name: SERVER_NAME, version: SERVER_VERSION },
    {
      instructions:
        `Acesso somente leitura a: ${sources.join("; ")}. CPF/CNPJ e dados bancários são mascarados. ` +
        "O mesmo imóvel pode existir no ERP (administração/locação) e no CRM (descrição e fotos): cruze pelo código " +
        "ou endereço. Cobranças, repasses e extratos não estão disponíveis na API pública do ERP.",
    },
  );

  for (const tool of buildTools(config, fetchImpl)) {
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
