// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Entrada HTTP nativa (Streamable HTTP), sem estado: cada requisição ganha um servidor MCP novo
 * (createMcpHandler do SDK), então qualquer réplica atende qualquer chamada e nada fica em sessão.
 * Rotas: POST /mcp (protocolo), GET /healthz e, com OAuth, os metadados do recurso (RFC 9728).
 * Logs em stderr só com método, rota, status e duração: nunca corpo, token ou resposta.
 * Limite de chamadas por usuário (sub do token; sem OAuth, um balde só) em memória, por minuto.
 */

import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { Readable } from "node:stream";
import type { AuthInfo, McpServer } from "@modelcontextprotocol/server";
import {
  bearerAuthChallengeResponse,
  createMcpHandler,
  getOAuthProtectedResourceMetadataUrl,
  verifyBearerToken,
} from "@modelcontextprotocol/server";
import { ConfigError, type Env } from "./config.js";
import { loadOAuthConfig, type OAuthConfig, UsuarioNaoPermitido, VerificadorJwt } from "./oauth.js";

export const CAMINHO_MCP = "/mcp";
const CAMINHO_SAUDE = "/healthz";
const PRM = "/.well-known/oauth-protected-resource";
/** Corpo máximo de uma chamada: chamadas de ferramenta são pequenas. */
const CORPO_MAXIMO = 1024 * 1024;

export interface HttpConfig {
  porta: number;
  host: string;
  oauth?: OAuthConfig;
  /** Chamadas por minuto por usuário; 0 desliga. */
  limitePorMinuto: number;
}

export function loadHttpConfig(env: Env): HttpConfig {
  const bruta = env.MCP_HTTP_PORTA?.trim() || "8080";
  const porta = Number(bruta);
  if (!Number.isInteger(porta) || porta < 0 || porta > 65535) {
    throw new ConfigError(`MCP_HTTP_PORTA inválida: "${bruta}".`);
  }
  const limiteBruto = env.MCP_LIMITE_POR_MINUTO?.trim() || "120";
  const limitePorMinuto = Number(limiteBruto);
  if (!Number.isInteger(limitePorMinuto) || limitePorMinuto < 0) {
    throw new ConfigError(`MCP_LIMITE_POR_MINUTO deve ser um inteiro (0 desliga); recebido: "${limiteBruto}".`);
  }
  return { porta, host: env.MCP_HTTP_HOST?.trim() || "0.0.0.0", oauth: loadOAuthConfig(env), limitePorMinuto };
}

/** Janela fixa de um minuto por chave. Só contadores em memória; a cada minuto novo, tudo zera. */
export class LimiteDeRequisicoes {
  private janela = 0;
  private readonly contagem = new Map<string, number>();

  constructor(
    private readonly porMinuto: number,
    private readonly agora: () => number = Date.now,
  ) {}

  /** Devolve os segundos até liberar, ou 0 se a chamada pode seguir. */
  consumir(chave: string): number {
    if (this.porMinuto <= 0) return 0;
    const t = this.agora();
    const janela = Math.floor(t / 60_000);
    if (janela !== this.janela) {
      this.janela = janela;
      this.contagem.clear();
    }
    const n = (this.contagem.get(chave) ?? 0) + 1;
    this.contagem.set(chave, n);
    return n > this.porMinuto ? Math.ceil(((janela + 1) * 60_000 - t) / 1000) : 0;
  }
}

/** Documento RFC 9728 que diz ao Claude onde fazer login. */
export function metadadosRecurso(oauth: OAuthConfig, nome: string): Record<string, unknown> {
  return {
    resource: oauth.recurso.href,
    authorization_servers: [oauth.emissor],
    bearer_methods_supported: ["header"],
    resource_name: nome,
    ...(oauth.escopos.length ? { scopes_supported: oauth.escopos } : {}),
  };
}

const json = (status: number, corpo: unknown, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json", ...extra } });

export interface OpcoesHttp {
  nome: string;
  /** Servidor MCP novo a cada requisição; clientes e prévias de escrita ficam fora, compartilhados. */
  criar: () => McpServer;
  oauth?: OAuthConfig;
  /** Chamadas por minuto por usuário (padrão 120); 0 desliga. */
  limitePorMinuto?: number;
  /** Para testes: verificador com chave local. */
  verificador?: VerificadorJwt;
}

/** Handler fetch completo (rotas + OAuth + MCP). Independe do node:http, o que facilita testar. */
export function criarHandlerHttp(opcoes: OpcoesHttp): (request: Request) => Promise<Response> {
  const mcp = createMcpHandler(() => opcoes.criar(), {
    maxRequestBodySize: CORPO_MAXIMO,
    onerror: (err) => console.error(`[${opcoes.nome}] erro no transporte: ${err.name}`),
  });
  const { oauth } = opcoes;
  const verificador = oauth ? (opcoes.verificador ?? new VerificadorJwt(oauth)) : undefined;
  const urlMetadados = oauth ? getOAuthProtectedResourceMetadataUrl(oauth.recurso) : undefined;
  const limite = new LimiteDeRequisicoes(opcoes.limitePorMinuto ?? 120);

  async function autenticar(request: Request): Promise<AuthInfo | Response> {
    if (!oauth || !verificador) return { token: "", clientId: "", scopes: [] };
    const opts = { verifier: verificador, requiredScopes: oauth.escopos, resourceMetadataUrl: urlMetadados };
    try {
      return await verifyBearerToken(request.headers.get("authorization"), opts);
    } catch (err) {
      if (err instanceof UsuarioNaoPermitido)
        return json(403, { error: "access_denied", error_description: err.message });
      return bearerAuthChallengeResponse(err, opts);
    }
  }

  return async (request) => {
    const { pathname } = new URL(request.url);
    if (pathname === CAMINHO_SAUDE) return new Response("ok", { status: 200 });
    // Atrás de um proxy que corta o prefixo, o caminho chega como /.well-known/oauth-protected-resource[/...].
    if (oauth && (pathname === PRM || pathname.startsWith(`${PRM}/`))) {
      if (request.method !== "GET") return new Response(null, { status: 405, headers: { allow: "GET" } });
      return json(200, metadadosRecurso(oauth, opcoes.nome), { "cache-control": "max-age=3600" });
    }
    if (pathname !== CAMINHO_MCP) return json(404, { error: "not_found" });
    const auth = await autenticar(request);
    if (auth instanceof Response) return auth;
    const espera = limite.consumir(String(auth.extra?.sub ?? "anonimo"));
    if (espera > 0) {
      return json(
        429,
        { error: "rate_limited", error_description: `Limite de chamadas por minuto atingido. Tente em ${espera} s.` },
        { "retry-after": String(espera) },
      );
    }
    return mcp.fetch(request, oauth ? { authInfo: auth } : undefined);
  };
}

/** Converte a requisição do node:http em Request (fetch), com o corpo em fluxo e cancelamento. */
function paraRequest(req: IncomingMessage, sinal: AbortSignal): Request {
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (Array.isArray(v)) for (const item of v) headers.append(k, item);
    else if (v !== undefined) headers.set(k, v);
  }
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
  const temCorpo = req.method !== "GET" && req.method !== "HEAD";
  return new Request(url, {
    method: req.method,
    headers,
    signal: sinal,
    ...(temCorpo ? { body: Readable.toWeb(req) as ReadableStream, duplex: "half" } : {}),
  } as RequestInit);
}

async function enviar(resposta: Response, res: ServerResponse): Promise<void> {
  const headers: Record<string, string | string[]> = {};
  resposta.headers.forEach((valor, chave) => {
    headers[chave] = chave === "set-cookie" ? resposta.headers.getSetCookie() : valor;
  });
  res.writeHead(resposta.status, headers);
  if (!resposta.body) {
    res.end();
    return;
  }
  // Escreve pedaço a pedaço: no SSE cada evento tem de sair na hora.
  const leitor = resposta.body.getReader();
  try {
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      if (!res.write(value)) await new Promise((ok) => res.once("drain", ok));
    }
  } finally {
    res.end();
  }
}

/** Sobe o servidor HTTP. Resolve quando está ouvindo. */
export async function escutar(opcoes: OpcoesHttp, porta: number, host: string): Promise<Server> {
  const handler = criarHandlerHttp(opcoes);
  const servidor = createServer(async (req, res) => {
    const inicio = performance.now();
    const cancelar = new AbortController();
    res.on("close", () => cancelar.abort());
    let status = 500;
    try {
      const resposta = await handler(paraRequest(req, cancelar.signal));
      status = resposta.status;
      await enviar(resposta, res);
    } catch (err) {
      console.error(`[${opcoes.nome}] falha ao atender: ${(err as Error).name}`);
      if (!res.headersSent) res.writeHead(500).end();
      else res.end();
    } finally {
      const rota = (req.url ?? "").split("?")[0];
      if (rota !== CAMINHO_SAUDE) {
        console.error(
          `[${opcoes.nome}] ${req.method} ${rota.startsWith(PRM) ? PRM : rota} ${status} ${Math.round(performance.now() - inicio)}ms`,
        );
      }
    }
  });
  // Sem keep-alive eterno: o proxy reabre conexões quando precisa.
  servidor.keepAliveTimeout = 65_000;
  servidor.requestTimeout = 120_000;
  await new Promise<void>((ok, falha) => {
    servidor.once("error", falha);
    servidor.listen(porta, host, () => ok());
  });
  return servidor;
}
