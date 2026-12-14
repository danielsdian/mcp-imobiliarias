// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Ajuste do ambiente nas extensões do Claude Desktop (.mcpb). O Desktop passa cada campo de
 * `user_config` como variável; um campo opcional em branco pode chegar vazio ou como o texto
 * literal `${user_config.x}`. Os dois casos viram "variável ausente", para valer o padrão.
 */

import type { Env } from "./config.js";

const NAO_PREENCHIDO = /^\$\{user_config\.[^}]*\}$/;

export function limparEnvDaExtensao(env: Env = process.env): Env {
  for (const [nome, valor] of Object.entries(env)) {
    if (valor !== undefined && (valor.trim() === "" || NAO_PREENCHIDO.test(valor.trim()))) delete env[nome];
  }
  return env;
}
