// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
import type { z } from "zod";

/**
 * Dicas MCP de comportamento. O padrão é somente leitura; as ferramentas de escrita
 * do ERP e do Google Contatos (desligadas por padrão) informam outras.
 */
export interface ToolAnnotations {
  readOnlyHint: boolean;
  destructiveHint: boolean;
  idempotentHint: boolean;
}

export const READ_ONLY_ANNOTATIONS: ToolAnnotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
};

/** Ferramenta MCP pronta para registro. Sem annotations, é somente leitura. */
export interface ToolDefinition {
  name: string;
  title: string;
  description: string;
  inputShape: z.ZodRawShape;
  outputShape?: z.ZodRawShape;
  annotations?: ToolAnnotations;
  run: (args: Record<string, unknown>) => Promise<unknown>;
}
