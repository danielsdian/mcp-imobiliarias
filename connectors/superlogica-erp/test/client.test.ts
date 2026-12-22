// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
import { describe, expect, it, vi } from "vitest";
import { mockFetch } from "../../../test-utils/helpers.js";
import {
  buildQuery,
  Limitador,
  limitadorDoProcesso,
  READ_ONLY_PATHS,
  SuperlogicaApiError,
  SuperlogicaClient,
} from "../src/client.js";
import { loadErpConfig, RITMO_PADRAO } from "../src/config.js";
import { SL } from "./fixtures.js";

const CFG = { ...SL, timeoutMs: 1_000 };

describe("buildQuery", () => {
  it("ignora vazios, converte booleanos e arrays no padrão PHP", () => {
    expect(buildQuery({ a: 1, b: undefined, c: "", d: true, e: false, ids: [1, 2] })).toBe(
      "?a=1&d=1&e=0&ids%5B%5D=1&ids%5B%5D=2",
    );
    expect(buildQuery({})).toBe("");
  });
});

describe("SuperlogicaClient", () => {
  it("faz GET com os headers de autenticação", async () => {
    const fetch = mockFetch([{ id: 1 }]);
    const client = new SuperlogicaClient(CFG, fetch);
    const data = await client.get("/contratos", { comStatus: "ativos" });

    expect(data).toEqual([{ id: 1 }]);
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("https://api.exemplo.test/imobiliaria/api/contratos?comStatus=ativos");
    expect(init?.method).toBe("GET");
    expect(init?.headers).toMatchObject({
      app_token: "app-token-de-teste",
      access_token: "access-token-de-teste",
    });
  });

  it("não expõe nenhum método de escrita", () => {
    const proto = Object.getOwnPropertyNames(SuperlogicaClient.prototype);
    expect(proto.sort()).toEqual(["constructor", "get", "getFinanceiro", "request"]);
  });

  it("recusa rotas fora da lista de leitura", async () => {
    const client = new SuperlogicaClient(CFG, mockFetch({}));
    await expect(client.get("/contratos/reajustar" as never)).rejects.toThrow("Rota não permitida");
    expect(READ_ONLY_PATHS).not.toContain("/contratos/reajustar");
  });

  it("explica erros de autenticação sem vazar tokens", async () => {
    const client = new SuperlogicaClient(CFG, mockFetch({ msg: "Token inválido" }, { status: 401 }));
    const err = (await client.get("/imoveis").catch((e: unknown) => e)) as SuperlogicaApiError;
    expect(err).toBeInstanceOf(SuperlogicaApiError);
    expect(err.status).toBe(401);
    expect(err.message).toContain("HTTP 401");
    expect(err.message).toContain("permissões");
    expect(err.message).not.toContain("access-token-de-teste");
    expect(err.message).not.toContain("app-token-de-teste");
  });

  it("trata resposta vazia e resposta não JSON", async () => {
    expect(await new SuperlogicaClient(CFG, mockFetch("")).get("/imoveis")).toEqual([]);
    await expect(new SuperlogicaClient(CFG, mockFetch("<html>")).get("/imoveis")).rejects.toThrow("não é JSON");
  });

  it("aplica timeout", async () => {
    const slow = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
        }),
    );
    const client = new SuperlogicaClient({ ...CFG, timeoutMs: 20 }, slow);
    await expect(client.get("/imoveis")).rejects.toThrow("não respondeu em 20 ms");
  });

  it("reporta falha de rede", async () => {
    const broken = vi.fn(async () => {
      throw new Error("ECONNREFUSED");
    });
    await expect(new SuperlogicaClient(CFG, broken).get("/imoveis")).rejects.toThrow("ECONNREFUSED");
  });
});

describe("ritmo das chamadas (recomendação da Superlógica)", () => {
  it("repete GET barrado por rajada (429) antes de falhar", async () => {
    let n = 0;
    const fetch = vi.fn(async () => (n++ === 0 ? new Response("", { status: 429 }) : new Response("[]")));
    const client = new SuperlogicaClient(CFG, fetch, { esperar: async () => {} });
    expect(await client.get("/imoveis")).toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("limita as chamadas simultâneas e espaça o início de cada uma", async () => {
    let relogio = 0;
    const esperas: number[] = [];
    const limitador = new Limitador(
      { concorrencia: 2, intervaloMs: 250 },
      async (ms) => {
        esperas.push(ms);
        relogio += ms;
      },
      () => relogio,
    );
    let ativos = 0;
    let pico = 0;
    const fetch = vi.fn(async () => {
      ativos++;
      pico = Math.max(pico, ativos);
      await new Promise((r) => setTimeout(r, 5));
      ativos--;
      return new Response("[]");
    });
    const client = new SuperlogicaClient(CFG, fetch, { limitador });
    await Promise.all(Array.from({ length: 5 }, () => client.getFinanceiro("/caixa")));
    expect(fetch).toHaveBeenCalledTimes(5);
    expect(pico).toBeLessThanOrEqual(2);
    expect(relogio).toBe(1000); // 5 inícios, 250 ms entre eles
    expect(esperas.every((ms) => ms > 0)).toBe(true);
  });

  it("loadErpConfig liga o ritmo padrão (4 simultâneas, 250 ms)", () => {
    expect(RITMO_PADRAO).toEqual({ concorrencia: 4, intervaloMs: 250 });
    expect(loadErpConfig({ SUPERLOGICA_APP_TOKEN: "a", SUPERLOGICA_ACCESS_TOKEN: "b" }).ritmo).toEqual(RITMO_PADRAO);
    expect(limitadorDoProcesso(RITMO_PADRAO)).toBe(limitadorDoProcesso({ ...RITMO_PADRAO }));
  });
});
