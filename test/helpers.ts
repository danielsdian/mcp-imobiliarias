import { vi } from "vitest";
import type { Config } from "../src/config.js";

export const TEST_CONFIG: Config = {
  appToken: "app-token-de-teste",
  accessToken: "access-token-de-teste",
  baseUrl: "https://api.exemplo.test/imobiliaria/api",
  timeoutMs: 1_000,
  maxResponseChars: 60_000,
  maskSensitive: true,
};

export function mockFetch(body: unknown, init: { status?: number } = {}) {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  return vi.fn(async (_url: string, _init?: RequestInit) => new Response(text, { status: init.status ?? 200 }));
}
