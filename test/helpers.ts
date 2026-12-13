import { vi } from "vitest";
import type { CommonConfig } from "../src/core/config.js";
import type { CrmConfig } from "../src/crm/config.js";
import type { ErpConfig } from "../src/erp/config.js";

export const COMMON: CommonConfig = { timeoutMs: 1_000, maxResponseChars: 60_000, maskSensitive: true };

export const SL = {
  appToken: "app-token-de-teste",
  accessToken: "access-token-de-teste",
  baseUrl: "https://api.exemplo.test/imobiliaria/api",
};

export const ERP_CONFIG: ErpConfig = { ...COMMON, ...SL };

export const CRM_CONFIG: CrmConfig = {
  ...COMMON,
  imoveisToken: "arbo-imoveis-token",
  leadsToken: "arbo-leads-token",
  imoveisBaseUrl: "https://arbo.exemplo.test/api",
  leadsBaseUrl: "https://leads.exemplo.test/production",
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
