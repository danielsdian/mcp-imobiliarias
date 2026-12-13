// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
import type { z } from "zod";

/**
 * Ferramenta MCP pronta para registro. Por padrão, toda ferramenta é somente leitura.
 * Uma ferramenta de escrita (hoje só no google-contatos, ligada por variável explícita)
 * declara `escrita`, para que o cliente MCP peça aprovação antes de executá-la.
 */
export interface ToolDefinition {
  name: string;
  title: string;
  description: string;
  inputShape: z.ZodRawShape;
  run: (args: Record<string, unknown>) => Promise<unknown>;
  /** Grava no sistema de origem. `destrutiva`: altera ou apaga dados que já existem. */
  escrita?: { destrutiva: boolean };
}
