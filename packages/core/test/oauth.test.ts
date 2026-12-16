// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
import { OAuthError } from "@modelcontextprotocol/server";
import { createLocalJWKSet, exportJWK, generateKeyPair, type JWTVerifyGetKey, SignJWT } from "jose";
import { beforeAll, describe, expect, it, vi } from "vitest";

// A chave remota (JWKS) vira uma chave local: nenhum teste sai para a rede.
const remotas: string[] = [];
let chaveLocal: JWTVerifyGetKey;
vi.mock("jose", async (importOriginal) => {
  const real = await importOriginal<typeof import("jose")>();
  return {
    ...real,
    createRemoteJWKSet: (url: URL) => {
      remotas.push(url.href);
      return (...args: Parameters<JWTVerifyGetKey>) => chaveLocal(...args);
    },
  };
});

const { ConfigError } = await import("../src/config.js");
const { descobrirJwks, loadOAuthConfig, UsuarioNaoPermitido, VerificadorJwt } = await import("../src/oauth.js");

const EMISSOR = "https://login.exemplo.com.br/";
const URL_PUBLICA = "https://mcp.exemplo.com.br/erp/mcp";
const base = {
  recurso: new URL(URL_PUBLICA),
  emissor: EMISSOR,
  audiencia: URL_PUBLICA,
  usuarios: ["auth0|123"],
  escopos: [],
};

let chaves: Awaited<ReturnType<typeof generateKeyPair>>;
beforeAll(async () => {
  chaves = await generateKeyPair("ES256");
  chaveLocal = createLocalJWKSet({ keys: [{ ...(await exportJWK(chaves.publicKey)), kid: "k1", alg: "ES256" }] });
});

const assinar = (claims: Record<string, unknown> = {}, sub = "auth0|123") =>
  new SignJWT(claims)
    .setProtectedHeader({ alg: "ES256", kid: "k1" })
    .setSubject(sub)
    .setIssuer(EMISSOR)
    .setAudience(URL_PUBLICA)
    .setExpirationTime("5m")
    .sign(chaves.privateKey);

describe("loadOAuthConfig", () => {
  it("aceita MCP_OAUTH_JWKS_URL e MCP_OAUTH_AUDIENCIA explícitas", () => {
    const c = loadOAuthConfig({
      MCP_OAUTH_EMISSOR: EMISSOR,
      MCP_URL_PUBLICA: URL_PUBLICA,
      MCP_OAUTH_USUARIOS: "a",
      MCP_OAUTH_JWKS_URL: "https://login.exemplo.com.br/jwks/",
      MCP_OAUTH_AUDIENCIA: "api://mcp",
    });
    expect(c).toMatchObject({ jwksUrl: "https://login.exemplo.com.br/jwks", audiencia: "api://mcp", escopos: [] });
  });

  it("devolve undefined sem MCP_OAUTH_EMISSOR e recusa JWKS sem HTTPS", () => {
    expect(loadOAuthConfig({ MCP_OAUTH_EMISSOR: "  " })).toBeUndefined();
    expect(() =>
      loadOAuthConfig({
        MCP_OAUTH_EMISSOR: EMISSOR,
        MCP_URL_PUBLICA: URL_PUBLICA,
        MCP_OAUTH_USUARIOS: "a",
        MCP_OAUTH_JWKS_URL: "http://login.exemplo.com.br/jwks",
      }),
    ).toThrow(ConfigError);
  });
});

describe("descobrirJwks", () => {
  it("usa o primeiro metadado que traz jwks_uri", async () => {
    const fetchImpl = vi.fn(async () => Response.json({ jwks_uri: "https://login.exemplo.com.br/oidc/jwks" }));
    await expect(descobrirJwks("https://login.exemplo.com.br///", fetchImpl)).resolves.toBe(
      "https://login.exemplo.com.br/oidc/jwks",
    );
    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://login.exemplo.com.br/.well-known/openid-configuration",
      expect.anything(),
    );
  });

  it("sem jwks_uri em nenhum metadado, pede MCP_OAUTH_JWKS_URL sem detalhe de erro", async () => {
    const fetchImpl = vi.fn(async () => Response.json({ issuer: EMISSOR }));
    const erro = await descobrirJwks(EMISSOR, fetchImpl).catch((e: Error) => e);
    expect(erro).toBeInstanceOf(ConfigError);
    expect((erro as Error).message).toBe(
      "Não achei o jwks_uri nos metadados de https://login.exemplo.com.br. Defina MCP_OAUTH_JWKS_URL.",
    );
  });

  it("com as duas URLs falhando, inclui a última falha na mensagem", async () => {
    const fetchImpl = vi.fn(async () => new Response("fora do ar", { status: 503 }));
    await expect(descobrirJwks(EMISSOR, fetchImpl)).rejects.toThrow(/Defina MCP_OAUTH_JWKS_URL\. \(.+\)$/);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("recusa um jwks_uri sem HTTPS", async () => {
    const fetchImpl = vi.fn(async () => Response.json({ jwks_uri: "http://login.exemplo.com.br/jwks" }));
    await expect(descobrirJwks(EMISSOR, fetchImpl)).rejects.toThrow(/HTTPS/);
  });
});

describe("VerificadorJwt", () => {
  it("sem chave fixa, usa MCP_OAUTH_JWKS_URL e guarda a chave para as próximas chamadas", async () => {
    remotas.length = 0;
    const fetchImpl = vi.fn();
    const v = new VerificadorJwt({ ...base, jwksUrl: "https://login.exemplo.com.br/jwks" }, undefined, fetchImpl);
    await v.verifyAccessToken(await assinar());
    await v.verifyAccessToken(await assinar());
    expect(remotas).toEqual(["https://login.exemplo.com.br/jwks"]);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("sem chave nem JWKS_URL, descobre o jwks_uri nos metadados do emissor", async () => {
    remotas.length = 0;
    const fetchImpl = vi.fn(async () => Response.json({ jwks_uri: "https://login.exemplo.com.br/descoberta" }));
    const v = new VerificadorJwt(base, undefined, fetchImpl);
    const info = await v.verifyAccessToken(await assinar());
    expect(remotas).toEqual(["https://login.exemplo.com.br/descoberta"]);
    expect(info.extra).toEqual({ sub: "auth0|123" });
  });

  it("lê escopos de scope, scp (lista ou texto) e client_id de azp ou client_id", async () => {
    const v = new VerificadorJwt(base, chaveLocal);
    expect(await v.verifyAccessToken(await assinar({ scope: "mcp ler", azp: "claude" }))).toMatchObject({
      scopes: ["mcp", "ler"],
      clientId: "claude",
    });
    expect(await v.verifyAccessToken(await assinar({ scp: ["mcp", 7], client_id: "outro" }))).toMatchObject({
      scopes: ["mcp"],
      clientId: "outro",
    });
    expect(await v.verifyAccessToken(await assinar({ scp: "a,b" }))).toMatchObject({
      scopes: ["a", "b"],
      clientId: "",
    });
    expect(await v.verifyAccessToken(await assinar({ azp: 42 }))).toMatchObject({ scopes: [], clientId: "" });
  });

  it("aceita pelo e-mail e recusa quem não está na lista, nem por sub nem por e-mail", async () => {
    const v = new VerificadorJwt({ ...base, usuarios: ["dono@exemplo.com.br"] }, chaveLocal);
    await expect(v.verifyAccessToken(await assinar({ email: "Dono@Exemplo.com.br" }, "x"))).resolves.toBeTruthy();
    await expect(v.verifyAccessToken(await assinar({ email: "outro@exemplo.com.br" }, "x"))).rejects.toBeInstanceOf(
      UsuarioNaoPermitido,
    );
    await expect(v.verifyAccessToken(await assinar({ email: 1 }, "x"))).rejects.toBeInstanceOf(UsuarioNaoPermitido);
  });

  it("token inválido vira OAuthError; erro que não é do jose sobe como está", async () => {
    const v = new VerificadorJwt(base, chaveLocal);
    await expect(v.verifyAccessToken("nao.e.jwt")).rejects.toBeInstanceOf(OAuthError);
    const quebrada = new VerificadorJwt(base, () => {
      throw new TypeError("chave quebrada");
    });
    await expect(quebrada.verifyAccessToken(await assinar())).rejects.toThrow(TypeError);
  });
});
