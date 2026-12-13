import type { z } from "zod";

/** Ferramenta MCP pronta para registro. Todas as ferramentas do projeto são somente leitura. */
export interface ToolDefinition {
  name: string;
  title: string;
  description: string;
  inputShape: z.ZodRawShape;
  run: (args: Record<string, unknown>) => Promise<unknown>;
}
