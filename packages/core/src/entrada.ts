// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Ponto de entrada comum: stdio (Claude Desktop, padrão) ou HTTP (servidor remoto), conforme
 * MCP_TRANSPORTE. A imagem Docker define MCP_TRANSPORTE=http.
 */

import type { AddressInfo } from "node:net";
import type { McpServer } from "@modelcontextprotocol/server";
import { ConfigError, type Env } from "./config.js";
import { escutar, loadHttpConfig } from "./http-server.js";
import { VERSION } from "./server.js";
import { runStdio } from "./stdio.js";

export interface Preparado {
  /** Cria um servidor MCP. No HTTP é chamado a cada requisição; prepare clientes e prévias fora dele. */
  criar: () => McpServer;
  summary: string;
  /** Versão do conector para o log de inicialização. Sem ela, vai a do núcleo. */
  versao?: string;
}

export type Transporte = "stdio" | "http";

export function transporteDe(env: Env): Transporte {
  const t = (env.MCP_TRANSPORTE?.trim() || "stdio").toLowerCase();
  if (t !== "stdio" && t !== "http") throw new ConfigError(`MCP_TRANSPORTE deve ser stdio ou http (recebido: "${t}").`);
  return t;
}

export function iniciar(nome: string, preparar: () => Preparado, env: Env = process.env): void {
  let transporte: Transporte;
  try {
    transporte = transporteDe(env);
  } catch (err) {
    console.error(`[${nome}] Erro de configuração: ${(err as Error).message}`);
    process.exit(1);
  }
  if (transporte === "stdio") {
    runStdio(nome, () => {
      const p = preparar();
      return { server: p.criar(), summary: p.summary, versao: p.versao };
    });
    return;
  }
  (async () => {
    const http = loadHttpConfig(env);
    const { criar, summary, versao } = preparar();
    const servidor = await escutar(
      { nome, criar, oauth: http.oauth, limitePorMinuto: http.limitePorMinuto },
      http.porta,
      http.host,
    );
    const { port } = servidor.address() as AddressInfo;
    const acesso = http.oauth
      ? "OAuth ligado."
      : "ATENÇÃO: sem OAuth; proteja o acesso no proxy (veja DOCKER.md) ou defina MCP_OAUTH_EMISSOR.";
    console.error(`${nome} v${versao ?? VERSION} pronto (http, porta ${port}). ${summary} ${acesso}`);
    const parar = () => servidor.close(() => process.exit(0));
    process.once("SIGTERM", parar);
    process.once("SIGINT", parar);
  })().catch((err) => {
    console.error(
      err instanceof ConfigError ? `[${nome}] Erro de configuração: ${err.message}` : `[${nome}] Erro fatal: ${err}`,
    );
    process.exit(1);
  });
}
