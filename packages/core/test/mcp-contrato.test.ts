// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Contrato MCP dos conectores TypeScript: o que o Claude enxerga em `tools/list`. Descrições
 * entram no contexto a cada conversa (orçamento de tokens), parâmetros precisam de `.describe()`
 * e as anotações precisam dizer a verdade sobre leitura e escrita.
 */
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { describe, expect, it, vi } from "vitest";
import { loadErpConfig } from "../../../connectors/superlogica-erp/src/config.js";
import { createErpServer } from "../../../connectors/superlogica-erp/src/server.js";

/**
 * Limite de caracteres da descrição de uma ferramenta (cerca de 130 tokens). Subiu de 350 para 450 em
 * 22/12/2026 para caber a sintaxe e a interação dos parâmetros que o TDQS pede. Descrições novas
 * devem caber em uma ou duas frases (regra 8 do AGENTS.md).
 */
const MAX_DESCRICAO = 450;
/** Limite de caracteres da descrição de um parâmetro (o maior é o `campos` das escritas de imóvel). */
const MAX_DESCRICAO_PARAMETRO = 300;

const nada = vi.fn(async () => new Response("{}"));

async function listar(server: { connect: (t: never) => Promise<void> }) {
  const client = new Client({ name: "contrato", version: "0.0.0" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a as never), client.connect(b)]);
  return (await client.listTools()).tools;
}

const ERP_ENV = {
  SUPERLOGICA_APP_TOKEN: "app-leitura",
  SUPERLOGICA_ACCESS_TOKEN: "access-leitura",
  SUPERLOGICA_ESCRITA: "1",
  SUPERLOGICA_ESCRITA_FINANCEIRA: "1",
  SUPERLOGICA_ESCRITA_ACCESS_TOKEN: "access-escrita",
};
const conectores = {
  "superlogica-erp (com toda a escrita ligada)": async () =>
    listar(createErpServer(loadErpConfig(ERP_ENV), nada as never)),
  "superlogica-erp (somente leitura)": async () =>
    listar(
      createErpServer(loadErpConfig({ SUPERLOGICA_APP_TOKEN: "a", SUPERLOGICA_ACCESS_TOKEN: "b" }), nada as never),
    ),
};

describe.each(Object.entries(conectores))("contrato MCP: %s", (_nome, carregar) => {
  it("expõe ferramentas com nome em português, sem repetição", async () => {
    const tools = await carregar();
    expect(tools.length).toBeGreaterThan(0);
    const nomes = tools.map((t) => t.name);
    expect(new Set(nomes).size).toBe(nomes.length);
    for (const n of nomes) expect(n, n).toMatch(/^[a-z]+(_[a-z0-9]+)+$/);
  });

  it("tem descrições concisas (orçamento de tokens)", async () => {
    for (const t of await carregar()) {
      expect(t.description?.trim().length ?? 0, `${t.name}: sem descrição`).toBeGreaterThan(20);
      expect(t.description!.length, `${t.name}: descrição longa demais`).toBeLessThanOrEqual(MAX_DESCRICAO);
    }
  });

  it("descreve todos os parâmetros (.describe() no zod)", async () => {
    for (const t of await carregar()) {
      const props = (t.inputSchema.properties ?? {}) as Record<string, { description?: string }>;
      for (const [campo, def] of Object.entries(props)) {
        expect(def.description?.trim(), `${t.name}.${campo} sem describe()`).toBeTruthy();
        expect(def.description!.length, `${t.name}.${campo} com descrição longa`).toBeLessThanOrEqual(
          MAX_DESCRICAO_PARAMETRO,
        );
      }
    }
  });

  it("anotações coerentes: leitura nunca é destrutiva; escrita nunca se declara somente leitura", async () => {
    for (const t of await carregar()) {
      const a = t.annotations;
      expect(a, `${t.name}: sem anotações`).toBeDefined();
      expect(typeof a!.readOnlyHint, t.name).toBe("boolean");
      expect(typeof a!.destructiveHint, t.name).toBe("boolean");
      if (a!.readOnlyHint) {
        expect(a!.destructiveHint, `${t.name}: leitura marcada como destrutiva`).toBe(false);
      } else {
        const props = Object.keys(t.inputSchema.properties ?? {});
        expect(props, `${t.name}: escrita sem confirmar`).toContain("confirmar");
        expect(props, `${t.name}: escrita sem idPrevia`).toContain("idPrevia");
      }
    }
  });

  it("não aceita URL, caminho ou método vindos do modelo", async () => {
    for (const t of await carregar()) {
      for (const campo of Object.keys(t.inputSchema.properties ?? {})) {
        expect(campo, `${t.name}.${campo}`).not.toMatch(/^(url|uri|path|caminho|rota|method|metodo|endpoint)$/i);
      }
    }
  });
});

describe("somente leitura quando a escrita está desligada", () => {
  it.each(["superlogica-erp (somente leitura)"] as const)("%s", async (nome) => {
    for (const t of await conectores[nome]()) expect(t.annotations?.readOnlyHint, t.name).toBe(true);
  });
});
