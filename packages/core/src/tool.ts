// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
import type { z } from "zod";

/** Ferramenta MCP pronta para registro. Todas as ferramentas do projeto são somente leitura. */
export interface ToolDefinition {
  name: string;
  title: string;
  description: string;
  inputShape: z.ZodRawShape;
  run: (args: Record<string, unknown>) => Promise<unknown>;
}
