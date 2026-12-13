// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/** Utilitários de teste compartilhados pelos conectores TypeScript. */
import type { CommonConfig } from "@mcp-imobiliarias/core/config.js";
import { vi } from "vitest";

export const COMMON: CommonConfig = { timeoutMs: 1_000, maxResponseChars: 60_000, maskSensitive: true };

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
