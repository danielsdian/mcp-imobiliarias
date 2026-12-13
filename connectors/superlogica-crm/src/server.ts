import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { FetchLike } from "@mcp-imobiliarias/core/http.js";
import { createMcpServer } from "@mcp-imobiliarias/core/server.js";
import type { ToolDefinition } from "@mcp-imobiliarias/core/tool.js";
import { ArboImoveisClient, ArboLeadsClient } from "./client.js";
import type { CrmConfig } from "./config.js";
import { arboImoveisTools, arboLeadsTools } from "./tools.js";

export const CRM_SERVER_NAME = "superlogica-crm";

export function crmSources(config: CrmConfig): string[] {
  return [config.imoveisToken && "imóveis", config.leadsToken && "leads"].filter((s): s is string => !!s);
}

export function createCrmServer(config: CrmConfig, fetchImpl?: FetchLike): McpServer {
  const { timeoutMs } = config;
  const tools: ToolDefinition[] = [];
  if (config.imoveisToken) {
    const client = new ArboImoveisClient(
      { imoveisBaseUrl: config.imoveisBaseUrl, token: config.imoveisToken, timeoutMs },
      fetchImpl,
    );
    tools.push(...arboImoveisTools(client));
  }
  if (config.leadsToken) {
    const client = new ArboLeadsClient({ leadsBaseUrl: config.leadsBaseUrl, token: config.leadsToken, timeoutMs }, fetchImpl);
    tools.push(...arboLeadsTools(client));
  }

  return createMcpServer(
    {
      name: CRM_SERVER_NAME,
      instructions:
        `Acesso somente leitura ao CRM Superlógica (Arbo Imóveis): ${crmSources(config).join(" e ")}. ` +
        "O CRM tem a descrição completa e as fotos dos imóveis. O mesmo imóvel pode existir no ERP " +
        "(servidor superlogica-erp): cruze pelo código (codigo, codigo_origem, ref_id) ou pelo endereço. " +
        "CPF/RG e dados bancários são mascarados.",
      tools,
    },
    config,
  );
}
