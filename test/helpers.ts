import { vi } from "vitest";
import type { Config } from "../src/config.js";

export const SL = {
  appToken: "app-token-de-teste",
  accessToken: "access-token-de-teste",
  baseUrl: "https://api.exemplo.test/imobiliaria/api",
};

export const TEST_CONFIG: Config = {
  superlogica: SL,
  timeoutMs: 1_000,
  maxResponseChars: 60_000,
  maskSensitive: true,
};

export const FULL_CONFIG: Config = {
  ...TEST_CONFIG,
  arbo: {
    imoveisToken: "arbo-imoveis-token",
    leadsToken: "arbo-leads-token",
    imoveisBaseUrl: "https://arbo.exemplo.test/api",
    leadsBaseUrl: "https://leads.exemplo.test/production",
  },
  google: { clientId: "cid", clientSecret: "csecret", refreshToken: "rtoken" },
};

export function mockFetch(body: unknown, init: { status?: number } = {}) {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  return vi.fn(async (_url: string, _init?: RequestInit) => new Response(text, { status: init.status ?? 200 }));
}

/** fetch simulado que responde conforme a URL. */
export function routeFetch(routes: Array<[RegExp, unknown]>) {
  return vi.fn(async (url: string, _init?: RequestInit) => {
    const hit = routes.find(([re]) => re.test(url));
    if (!hit) return new Response(`sem rota simulada para ${url}`, { status: 404 });
    return new Response(JSON.stringify(hit[1]), { status: 200 });
  });
}
