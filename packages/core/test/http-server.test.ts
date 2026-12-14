// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
import type { AddressInfo } from "node:net";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { McpServer } from "@modelcontextprotocol/server";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ConfigError } from "../src/config.js";
import { transporteDe } from "../src/entrada.js";
import { criarHandlerHttp, escutar, LimiteDeRequisicoes, loadHttpConfig } from "../src/http-server.js";
import { descobrirJwks, loadOAuthConfig, type OAuthConfig, VerificadorJwt } from "../src/oauth.js";

const URL_PUBLICA = "https://mcp.exemplo.com.br/erp/mcp";
const EMISSOR = "https://login.exemplo.com.br/";

function criar(): McpServer {
  const s = new McpServer({ name: "teste", version: "0.0.0" });
  s.registerTool("eco", { description: "Eco.", inputSchema: z.object({ texto: z.string() }) }, async ({ texto }) => ({
    content: [{ type: "text", text: texto }],
  }));
  return s;
}

const oauth: OAuthConfig = {
  recurso: new URL(URL_PUBLICA),
  emissor: EMISSOR,
  audiencia: URL_PUBLICA,
  usuarios: ["dono@exemplo.com.br"],
  escopos: [],
};

let chaves: Awaited<ReturnType<typeof generateKeyPair>>;
let verificador: VerificadorJwt;

beforeAll(async () => {
  chaves = await generateKeyPair("ES256");
  const jwk = { ...(await exportJWK(chaves.publicKey)), kid: "k1", alg: "ES256" };
  verificador = new VerificadorJwt(oauth, createLocalJWKSet({ keys: [jwk] }));
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterAll(() => vi.restoreAllMocks());

async function token(
  claims: Record<string, unknown> = {},
  opts: { aud?: string; iss?: string; exp?: string; sub?: string } = {},
) {
  return new SignJWT({ email: "dono@exemplo.com.br", scope: "mcp", ...claims })
    .setProtectedHeader({ alg: "ES256", kid: "k1" })
    .setSubject(opts.sub ?? "auth0|123")
    .setIssuer(opts.iss ?? EMISSOR)
    .setAudience(opts.aud ?? URL_PUBLICA)
    .setIssuedAt()
    .setExpirationTime(opts.exp ?? "5m")
    .sign(chaves.privateKey);
}

const initialize = (auth?: string) =>
  new Request("http://interno/mcp", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...(auth ? { authorization: auth } : {}),
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "0" } },
    }),
  });

describe("configuração", () => {
  it("transporte padrão é stdio; valores fora da lista são recusados", () => {
    expect(transporteDe({})).toBe("stdio");
    expect(transporteDe({ MCP_TRANSPORTE: "HTTP" })).toBe("http");
    expect(() => transporteDe({ MCP_TRANSPORTE: "sse" })).toThrow(ConfigError);
  });

  it("porta e OAuth", () => {
    expect(loadHttpConfig({})).toEqual({ porta: 8080, host: "0.0.0.0", oauth: undefined, limitePorMinuto: 120 });
    expect(loadHttpConfig({ MCP_LIMITE_POR_MINUTO: "0" }).limitePorMinuto).toBe(0);
    expect(() => loadHttpConfig({ MCP_HTTP_PORTA: "abc" })).toThrow(ConfigError);
    expect(() => loadHttpConfig({ MCP_LIMITE_POR_MINUTO: "-1" })).toThrow(ConfigError);
    expect(() => loadOAuthConfig({ MCP_OAUTH_EMISSOR: EMISSOR })).toThrow(/MCP_URL_PUBLICA/);
    expect(() => loadOAuthConfig({ MCP_OAUTH_EMISSOR: EMISSOR, MCP_URL_PUBLICA: URL_PUBLICA })).toThrow(
      /MCP_OAUTH_USUARIOS/,
    );
    expect(() =>
      loadOAuthConfig({ MCP_OAUTH_EMISSOR: "http://login", MCP_URL_PUBLICA: URL_PUBLICA, MCP_OAUTH_USUARIOS: "a" }),
    ).toThrow(/HTTPS/);
    const c = loadOAuthConfig({
      MCP_OAUTH_EMISSOR: EMISSOR,
      MCP_URL_PUBLICA: URL_PUBLICA,
      MCP_OAUTH_USUARIOS: "Dono@Exemplo.com.br, auth0|9",
      MCP_OAUTH_ESCOPOS: "mcp",
    });
    expect(c).toMatchObject({
      emissor: EMISSOR,
      audiencia: URL_PUBLICA,
      usuarios: ["dono@exemplo.com.br", "auth0|9"],
      escopos: ["mcp"],
    });
  });

  it("descobre o jwks_uri nos metadados do emissor, só com GET", async () => {
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      expect(init?.method).toBe("GET");
      if (url.endsWith("/openid-configuration")) return new Response("{}", { status: 404 });
      return Response.json({ jwks_uri: "https://login.exemplo.com.br/jwks" });
    });
    await expect(descobrirJwks(EMISSOR, fetchImpl)).resolves.toBe("https://login.exemplo.com.br/jwks");
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://login.exemplo.com.br/.well-known/oauth-authorization-server",
      expect.anything(),
    );
  });
});

describe("rotas sem OAuth", () => {
  const handler = criarHandlerHttp({ nome: "teste", criar });

  it("healthz, 404 e initialize", async () => {
    expect((await handler(new Request("http://interno/healthz"))).status).toBe(200);
    expect((await handler(new Request("http://interno/outra"))).status).toBe(404);
    expect((await handler(new Request("http://interno/.well-known/oauth-protected-resource"))).status).toBe(404);
    const r = await handler(initialize());
    expect(r.status).toBe(200);
    expect(await r.text()).toContain('"serverInfo"');
  });
});

describe("rotas com OAuth", () => {
  const handler = criarHandlerHttp({ nome: "teste", criar, oauth, verificador: undefined as never });
  const comVerificador = () => criarHandlerHttp({ nome: "teste", criar, oauth, verificador });

  it("metadados do recurso (RFC 9728), com ou sem o caminho no fim", async () => {
    for (const caminho of ["/.well-known/oauth-protected-resource", "/.well-known/oauth-protected-resource/erp/mcp"]) {
      const r = await handler(new Request(`http://interno${caminho}`));
      expect(r.status).toBe(200);
      expect(await r.json()).toEqual({
        resource: URL_PUBLICA,
        authorization_servers: [EMISSOR],
        bearer_methods_supported: ["header"],
        resource_name: "teste",
      });
    }
  });

  it("sem token: 401 com resource_metadata no WWW-Authenticate", async () => {
    const r = await comVerificador()(initialize());
    expect(r.status).toBe(401);
    expect(r.headers.get("www-authenticate")).toContain(
      'resource_metadata="https://mcp.exemplo.com.br/.well-known/oauth-protected-resource/erp/mcp"',
    );
  });

  it("token válido de usuário permitido passa", async () => {
    const r = await comVerificador()(initialize(`Bearer ${await token()}`));
    expect(r.status).toBe(200);
  });

  it("audiência, emissor, validade e assinatura são conferidos", async () => {
    const h = comVerificador();
    for (const t of [
      await token({}, { aud: "https://outro.exemplo.com.br/mcp" }),
      await token({}, { iss: "https://falso.exemplo.com.br/" }),
      await token({}, { exp: "-1m" }),
      `${(await token()).slice(0, -4)}AAAA`,
    ]) {
      expect((await h(initialize(`Bearer ${t}`))).status).toBe(401);
    }
  });

  it("token HS256 é recusado mesmo com claims certos", async () => {
    const hs = await new SignJWT({ email: "dono@exemplo.com.br" })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("x")
      .setIssuer(EMISSOR)
      .setAudience(URL_PUBLICA)
      .setExpirationTime("5m")
      .sign(new TextEncoder().encode("segredo-qualquer-com-32-bytes!!!"));
    expect((await comVerificador()(initialize(`Bearer ${hs}`))).status).toBe(401);
  });

  it("usuário fora da lista: 403", async () => {
    const r = await comVerificador()(initialize(`Bearer ${await token({ email: "outro@exemplo.com.br" })}`));
    expect(r.status).toBe(403);
  });

  it("escopo exigido ausente: 403 insufficient_scope", async () => {
    const h = criarHandlerHttp({ nome: "teste", criar, oauth: { ...oauth, escopos: ["erp"] }, verificador });
    const r = await h(initialize(`Bearer ${await token()}`));
    expect(r.status).toBe(403);
    expect(r.headers.get("www-authenticate")).toContain("insufficient_scope");
  });
});

describe("servidor HTTP de verdade", () => {
  it("cliente MCP lista e chama ferramentas, um servidor novo por requisição", async () => {
    const fabrica = vi.fn(criar);
    const servidor = await escutar({ nome: "teste", criar: fabrica }, 0, "127.0.0.1");
    try {
      const { port } = servidor.address() as AddressInfo;
      const client = new Client({ name: "t", version: "0" });
      await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)));
      expect((await client.listTools()).tools.map((t) => t.name)).toEqual(["eco"]);
      const r = await client.callTool({ name: "eco", arguments: { texto: "olá" } });
      expect(r.content).toEqual([{ type: "text", text: "olá" }]);
      expect(fabrica.mock.calls.length).toBeGreaterThanOrEqual(3);
      await client.close();
    } finally {
      await new Promise((ok) => servidor.close(ok));
    }
  });
});

describe("limite de requisições por usuário", () => {
  it("conta por chave numa janela de um minuto e zera no minuto seguinte", () => {
    let t = 60_000 * 1000 + 50_000;
    const l = new LimiteDeRequisicoes(2, () => t);
    expect([l.consumir("a"), l.consumir("a"), l.consumir("b")]).toEqual([0, 0, 0]);
    expect(l.consumir("a")).toBe(10);
    t += 10_000;
    expect(l.consumir("a")).toBe(0);
    expect(new LimiteDeRequisicoes(0).consumir("a")).toBe(0);
  });

  it("devolve 429 com Retry-After ao passar do limite, separado por usuário", async () => {
    const h = criarHandlerHttp({ nome: "teste", criar, oauth, verificador, limitePorMinuto: 1 });
    const dono = `Bearer ${await token()}`;
    expect((await h(initialize(dono))).status).toBe(200);
    const r = await h(initialize(dono));
    expect(r.status).toBe(429);
    expect(Number(r.headers.get("retry-after"))).toBeGreaterThan(0);
    const outro = `Bearer ${await token({}, { sub: "auth0|outro" })}`;
    expect((await h(initialize(outro))).status).toBe(200);
  });

  it("sem token não gasta o limite de ninguém (401 antes)", async () => {
    const h = criarHandlerHttp({ nome: "teste", criar, oauth, verificador, limitePorMinuto: 1 });
    for (let i = 0; i < 3; i++) expect((await h(initialize())).status).toBe(401);
    expect((await h(initialize(`Bearer ${await token()}`))).status).toBe(200);
  });
});
