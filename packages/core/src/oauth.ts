// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * OAuth 2.1 do servidor remoto: o conector é só *resource server*. Quem faz login, consentimento e
 * emissão de tokens é um provedor externo (Auth0, Keycloak, Authentik...). Aqui o access token (JWT)
 * é validado pela chave pública do provedor (JWKS): emissor, audiência (a URL pública do conector),
 * validade e escopos. Depois, só passa quem está na lista de usuários permitidos.
 * Nada é guardado além da chave pública do provedor, que o jose mantém em memória.
 */

import type { AuthInfo, OAuthTokenVerifier } from "@modelcontextprotocol/server";
import { OAuthError, OAuthErrorCode } from "@modelcontextprotocol/server";
import { createRemoteJWKSet, type JWTPayload, type JWTVerifyGetKey, errors as joseErrors, jwtVerify } from "jose";
import { ConfigError, type Env, httpsUrl } from "./config.js";
import { defaultFetch, type FetchLike, getJson } from "./http.js";

export interface OAuthConfig {
  /** URL pública do endpoint MCP, como o usuário digita no Claude (ex.: https://mcp.exemplo.com.br/erp/mcp). */
  recurso: URL;
  /** Issuer do provedor OAuth (vai em authorization_servers e é conferido no claim iss). */
  emissor: string;
  /** Audiência esperada no token; por padrão, a URL pública. */
  audiencia: string;
  /** URL da chave pública; sem ela, é descoberta nos metadados do emissor. */
  jwksUrl?: string;
  /** sub ou e-mail permitidos (minúsculas). */
  usuarios: string[];
  /** Escopos exigidos em todo token. */
  escopos: string[];
}

const lista = (raw: string | undefined) =>
  (raw ?? "")
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);

/** Lê o OAuth das variáveis MCP_OAUTH_*. Devolve undefined quando MCP_OAUTH_EMISSOR não está definida. */
export function loadOAuthConfig(env: Env): OAuthConfig | undefined {
  const emissorBruto = env.MCP_OAUTH_EMISSOR?.trim();
  if (!emissorBruto) return undefined;
  const publica = env.MCP_URL_PUBLICA?.trim();
  if (!publica)
    throw new ConfigError(
      "Com MCP_OAUTH_EMISSOR, defina MCP_URL_PUBLICA (a URL do conector no Claude, terminada em /mcp).",
    );
  const recurso = new URL(httpsUrl("MCP_URL_PUBLICA", publica, publica));
  const usuarios = lista(env.MCP_OAUTH_USUARIOS).map((u) => u.toLowerCase());
  if (usuarios.length === 0) {
    throw new ConfigError(
      "Com MCP_OAUTH_EMISSOR, defina MCP_OAUTH_USUARIOS (sub ou e-mail de quem pode usar, separados por vírgula).",
    );
  }
  // O issuer é comparado como string exata; a barra final faz parte dele em alguns provedores (ex.: Auth0).
  httpsUrl("MCP_OAUTH_EMISSOR", emissorBruto, emissorBruto);
  const jwks = env.MCP_OAUTH_JWKS_URL?.trim();
  return {
    recurso,
    emissor: emissorBruto,
    audiencia: env.MCP_OAUTH_AUDIENCIA?.trim() || recurso.href,
    jwksUrl: jwks ? httpsUrl("MCP_OAUTH_JWKS_URL", jwks, jwks) : undefined,
    usuarios,
    escopos: lista(env.MCP_OAUTH_ESCOPOS),
  };
}

/** Descobre o jwks_uri nos metadados do emissor (OpenID Connect, depois RFC 8414). Só GET, sem redirecionamento. */
export async function descobrirJwks(
  emissor: string,
  fetchImpl: FetchLike = defaultFetch,
  timeoutMs = 10_000,
): Promise<string> {
  let base = emissor;
  while (base.endsWith("/")) base = base.slice(0, -1);
  const opts = { service: "O provedor OAuth", timeoutMs, fetchImpl };
  let ultimoErro: unknown;
  for (const caminho of ["/.well-known/openid-configuration", "/.well-known/oauth-authorization-server"]) {
    try {
      const meta = (await getJson(base + caminho, {}, opts)) as { jwks_uri?: unknown };
      if (typeof meta?.jwks_uri === "string") return httpsUrl("jwks_uri do provedor", meta.jwks_uri, meta.jwks_uri);
    } catch (err) {
      ultimoErro = err;
    }
  }
  throw new ConfigError(
    `Não achei o jwks_uri nos metadados de ${base}. Defina MCP_OAUTH_JWKS_URL.` +
      (ultimoErro ? ` (${(ultimoErro as Error).message})` : ""),
  );
}

function escoposDe(payload: JWTPayload): string[] {
  const { scope, scp } = payload as { scope?: unknown; scp?: unknown };
  if (typeof scope === "string") return lista(scope);
  if (Array.isArray(scp)) return scp.filter((s): s is string => typeof s === "string");
  if (typeof scp === "string") return lista(scp);
  return [];
}

/** Erro de usuário fora da lista: vira 403, não 401, para o Claude não repetir o login em laço. */
export class UsuarioNaoPermitido extends Error {
  constructor() {
    super("Usuário sem permissão neste conector.");
    this.name = "UsuarioNaoPermitido";
  }
}

/** Verificador de access tokens JWT para o verifyBearerToken do SDK. */
export class VerificadorJwt implements OAuthTokenVerifier {
  private chave?: JWTVerifyGetKey;

  constructor(
    private readonly config: OAuthConfig,
    /** Para testes: chave fixa (createLocalJWKSet). */
    chave?: JWTVerifyGetKey,
    private readonly fetchImpl: FetchLike = defaultFetch,
  ) {
    this.chave = chave;
  }

  private async obterChave(): Promise<JWTVerifyGetKey> {
    if (!this.chave) {
      const url = this.config.jwksUrl ?? (await descobrirJwks(this.config.emissor, this.fetchImpl));
      this.chave = createRemoteJWKSet(new URL(url));
    }
    return this.chave;
  }

  async verifyAccessToken(token: string): Promise<AuthInfo> {
    let payload: JWTPayload;
    try {
      ({ payload } = await jwtVerify(token, await this.obterChave(), {
        issuer: this.config.emissor,
        audience: this.config.audiencia,
        // Só assinaturas assimétricas: um HS256 com segredo adivinhado não pode passar.
        algorithms: ["RS256", "RS384", "RS512", "PS256", "PS384", "PS512", "ES256", "ES384", "ES512", "EdDSA"],
        requiredClaims: ["exp", "sub"],
      }));
    } catch (err) {
      if (err instanceof joseErrors.JOSEError)
        throw new OAuthError(OAuthErrorCode.InvalidToken, "Token inválido ou expirado.");
      throw err;
    }
    const sub = String(payload.sub).toLowerCase();
    const email = typeof payload.email === "string" ? payload.email.toLowerCase() : undefined;
    if (!this.config.usuarios.includes(sub) && !(email && this.config.usuarios.includes(email))) {
      throw new UsuarioNaoPermitido();
    }
    const clientId =
      (payload as { azp?: unknown; client_id?: unknown }).azp ?? (payload as { client_id?: unknown }).client_id;
    return {
      token,
      clientId: typeof clientId === "string" ? clientId : "",
      scopes: escoposDe(payload),
      expiresAt: payload.exp,
      resource: this.config.recurso,
      extra: { sub: payload.sub },
    };
  }
}
