// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
import { describe, expect, it, vi } from "vitest";
import { ApiError, buildQuery, type FetchLike, getJson, redactSecrets } from "../src/http.js";

function naoDeveResolver(): never {
  throw new Error("a chamada deveria falhar");
}

const OPTS = { service: "A API de teste", timeoutMs: 50 };
const SEGREDO = "tok-super-secreto-123";

function opts(fetchImpl: FetchLike) {
  return { ...OPTS, fetchImpl };
}

describe("getJson", () => {
  it("faz GET sem seguir redirecionamentos e envia os headers", async () => {
    const fetchImpl = vi.fn(async (_u: string, _i?: RequestInit) => new Response('{"ok":true}'));
    await expect(getJson("https://api.exemplo.com.br/x", { app_token: "a" }, opts(fetchImpl))).resolves.toEqual({
      ok: true,
    });
    const init = fetchImpl.mock.calls[0][1]!;
    expect(init.method).toBe("GET");
    expect(init.redirect).toBe("error");
    expect(init.headers).toMatchObject({ Accept: "application/json", app_token: "a" });
  });

  it("transforma redirecionamento bloqueado em erro de rede, sem a URL com segredo", async () => {
    const fetchImpl: FetchLike = async (url) => {
      throw new TypeError(`redirect mode is set to error: ${url}`);
    };
    const err = await getJson(`https://api.exemplo.com.br/x?access_token=${SEGREDO}&a=1`, {}, opts(fetchImpl)).then(
      naoDeveResolver,
      (e: Error & { status?: number }) => e,
    );
    expect(err).toBeInstanceOf(ApiError);
    expect(err.message).toContain("Falha de rede");
    expect(err.message).not.toContain(SEGREDO);
    expect(err.message).toContain("access_token=[OCULTO]");
  });

  it("devolve erro claro no timeout", async () => {
    const fetchImpl: FetchLike = (_u, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
      });
    await expect(getJson("https://api.exemplo.com.br/x", {}, opts(fetchImpl))).rejects.toThrow(
      /não respondeu em 50 ms/,
    );
  });

  it("erro de rede não vaza headers de autenticação", async () => {
    const fetchImpl: FetchLike = async () => {
      throw new Error("ECONNRESET");
    };
    const err = await getJson("https://api.exemplo.com.br/x", { access_token: SEGREDO }, opts(fetchImpl)).then(
      naoDeveResolver,
      (e: Error & { status?: number }) => e,
    );
    expect(err.message).toContain("ECONNRESET");
    expect(err.message).not.toContain(SEGREDO);
  });

  it.each([400, 404, 500, 503])("HTTP %i vira ApiError com status, sem headers nem query", async (status) => {
    const fetchImpl = vi.fn(async () => new Response("falhou", { status }));
    const err = await getJson(
      `https://api.exemplo.com.br/x?token=${SEGREDO}`,
      { access_token: SEGREDO },
      opts(fetchImpl),
    ).then(naoDeveResolver, (e: Error & { status?: number }) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(status);
    expect(err.message).toContain(`HTTP ${status}`);
    expect(err.message).not.toContain(SEGREDO);
    expect(err.message).not.toContain("api.exemplo.com.br");
  });

  it("dá dica de token em 401 e 403", async () => {
    for (const status of [401, 403]) {
      const err = await getJson(
        "https://a.test/x",
        {},
        opts(async () => new Response("", { status })),
      ).then(naoDeveResolver, (e: Error & { status?: number }) => e);
      expect(err.message).toContain("Verifique o token");
    }
  });

  it("tira parâmetros sensíveis do corpo de erro e limita o detalhe a 300 caracteres", async () => {
    const corpo = `erro em https://x.test/p?app_token=${SEGREDO}&secret=${SEGREDO}&key=${SEGREDO}` + "z".repeat(500);
    const err = await getJson(
      "https://a.test/x",
      {},
      opts(async () => new Response(corpo, { status: 500 })),
    ).then(naoDeveResolver, (e: Error & { status?: number }) => e);
    expect(err.message).not.toContain(SEGREDO);
    expect(err.message.length).toBeLessThan(450);
  });

  it("corpo vazio vira lista vazia e corpo que não é JSON vira erro", async () => {
    await expect(
      getJson(
        "https://a.test/x",
        {},
        opts(async () => new Response("  ")),
      ),
    ).resolves.toEqual([]);
    await expect(
      getJson(
        "https://a.test/x",
        {},
        opts(async () => new Response("<html>")),
      ),
    ).rejects.toThrow(/não é JSON/);
  });
});

describe("redactSecrets", () => {
  it.each(["access_token", "app_token", "token", "secret", "key", "ACCESS_TOKEN"])("oculta %s", (nome) => {
    expect(redactSecrets(`GET https://x.test/p?a=1&${nome}=abc123&b=2`)).toBe(
      `GET https://x.test/p?a=1&${nome}=[OCULTO]&b=2`,
    );
  });

  it("não mexe em parâmetros comuns nem em palavras parecidas", () => {
    const texto = "https://x.test/p?monkey=1&keyboard=2&pagina=3";
    expect(redactSecrets(texto)).toBe(texto);
  });

  it("oculta no início do texto e depois de espaço", () => {
    expect(redactSecrets("token=abc falhou")).toBe("token=[OCULTO] falhou");
  });
});

describe("buildQuery", () => {
  it("ignora vazios, converte booleanos e usa o padrão PHP para listas", () => {
    expect(buildQuery({ a: undefined, b: null, c: "", d: true, e: false, f: [1, 2], g: 0 })).toBe(
      "?d=1&e=0&f%5B%5D=1&f%5B%5D=2&g=0",
    );
    expect(buildQuery({})).toBe("");
  });
});
