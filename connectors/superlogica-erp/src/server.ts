import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { FetchLike } from "@mcp-imobiliarias/core/http.js";
import { createMcpServer } from "@mcp-imobiliarias/core/server.js";
import { SuperlogicaClient } from "./client.js";
import type { ErpConfig } from "./config.js";
import { superlogicaTools } from "./tools.js";

export const ERP_SERVER_NAME = "superlogica-erp";

export function createErpServer(config: ErpConfig, fetchImpl?: FetchLike): McpServer {
  return createMcpServer(
    {
      name: ERP_SERVER_NAME,
      instructions:
        "Acesso somente leitura ao ERP Superlógica Imobiliárias: contratos, imóveis administrados, encargos/IPTU, " +
        "manutenções, vistorias e despesas. CPF/CNPJ e dados bancários são mascarados. Para descrição completa e " +
        "fotos de um imóvel, use o servidor do CRM (superlogica-crm), cruzando pelo código ou pelo endereço.",
      tools: superlogicaTools(new SuperlogicaClient(config, fetchImpl)),
    },
    config,
  );
}
