// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias

import { readFileSync } from "node:fs";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createMcpServer, enxugarFerramenta, formatResult, makeHandler, VERSION } from "../src/server.js";
import type { ToolDefinition } from "../src/tool.js";

const CONFIG = { timeoutMs: 1000, maxResponseChars: 200, maskSensitive: true };
const CPF = "529.982.247-25";

const eco: ToolDefinition = {
  name: "eco",
  title: "Eco",
  description: "Devolve o que recebe.",
  inputShape: { texto: z.string().describe("Texto.") },
  run: async (a) => ({ texto: a.texto, st_cpf_pes: CPF, vazio: null }),
};

describe("formatResult", () => {
  it("mascara antes de truncar e avisa quando trunca", () => {
    const grande = Array.from({ length: 100 }, (_, i) => ({ id_x: i, st_cpf_pes: CPF }));
    const texto = formatResult(grande, CONFIG);
    expect(texto).not.toContain(CPF);
    expect(texto).toMatch(/Resposta truncada em 200 caracteres: \d+ de 100 registros/);
  });

  it("não trunca respostas pequenas e respeita MCP_MASK_SENSITIVE=false", () => {
    expect(formatResult({ a: 1 }, CONFIG)).toBe('{"a":1}');
    expect(formatResult({ st_cpf_pes: CPF }, { ...CONFIG, maskSensitive: false })).toContain(CPF);
  });
});

describe("makeHandler", () => {
  it("devolve o resultado mascarado", async () => {
    const r = await makeHandler(eco, CONFIG)({ texto: "oi" });
    expect(r.isError).toBeUndefined();
    expect((r.content[0] as { text: string }).text).not.toContain(CPF);
  });

  it("erros viram isError e não vazam CPF nem quebram o servidor", async () => {
    const falha: ToolDefinition = {
      ...eco,
      run: async () => {
        throw new Error(`falhou para ${CPF}`);
      },
    };
    const r = await makeHandler(falha, CONFIG)({});
    expect(r.isError).toBe(true);
    expect((r.content[0] as { text: string }).text).not.toContain(CPF);
  });

  it("aceita argumentos ausentes", async () => {
    const r = await makeHandler(eco, CONFIG)(undefined as never);
    expect(r.isError).toBeUndefined();
  });
});

describe("createMcpServer", () => {
  it("registra ferramentas somente leitura por padrão e respeita annotations próprias", async () => {
    const escreve: ToolDefinition = {
      ...eco,
      name: "grava",
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false },
    };
    const server = createMcpServer({ name: "teste", instructions: "x", tools: [eco, escreve] }, CONFIG);
    const client = new Client({ name: "cliente", version: "0" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(a), client.connect(b)]);

    const { tools } = await client.listTools();
    const porNome = Object.fromEntries(tools.map((t) => [t.name, t]));
    expect(porNome.eco.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false, openWorldHint: true });
    expect(porNome.grava.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: true });

    const r = await client.callTool({ name: "eco", arguments: { texto: "oi" } });
    expect(JSON.stringify(r)).not.toContain(CPF);
    await client.close();
  });

  it("tools/list sai sem $schema, limites MAX_SAFE_INTEGER, título repetido nem taskSupport forbidden", async () => {
    const conta: ToolDefinition = { ...eco, name: "conta", inputShape: { n: z.number().int().describe("N.") } };
    const server = createMcpServer({ name: "teste", instructions: "x", tools: [conta] }, CONFIG);
    const client = new Client({ name: "cliente", version: "0" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(a), client.connect(b)]);
    const { tools } = await client.listTools();
    const texto = JSON.stringify(tools);
    expect(texto).not.toContain("$schema");
    expect(texto).not.toContain(String(Number.MAX_SAFE_INTEGER));
    expect(texto).not.toContain("forbidden");
    expect(tools[0].annotations).not.toHaveProperty("title");
    await client.close();

    const enxuta = enxugarFerramenta({
      title: "Conta",
      annotations: { title: "Conta", readOnlyHint: true },
      execution: { taskSupport: "forbidden" },
      inputSchema: {
        $schema: "x",
        properties: { n: { type: "integer", minimum: -Number.MAX_SAFE_INTEGER, maximum: Number.MAX_SAFE_INTEGER } },
      },
    });
    expect(enxuta).toEqual({
      title: "Conta",
      annotations: { readOnlyHint: true },
      inputSchema: { properties: { n: { type: "integer" } } },
    });
  });

  it("anuncia o nome legível: MCP_NOME, depois o title do conector, depois o name", async () => {
    const anunciado = async (spec: { title?: string }, nomeExibicao?: string) => {
      const server = createMcpServer(
        { name: "teste", instructions: "x", tools: [eco], ...spec },
        { ...CONFIG, nomeExibicao },
      );
      const client = new Client({ name: "cliente", version: "0" });
      const [a, b] = InMemoryTransport.createLinkedPair();
      await Promise.all([server.connect(a), client.connect(b)]);
      const info = client.getServerVersion();
      await client.close();
      return [info?.name, info?.title];
    };
    expect(await anunciado({})).toEqual(["teste", "teste"]);
    expect(await anunciado({ title: "Teste ERP" })).toEqual(["Teste ERP", "Teste ERP"]);
    expect(await anunciado({ title: "Teste ERP" }, "Outra conta")).toEqual(["Outra conta", "Outra conta"]);
  });

  it("anuncia no handshake a versão do conector e, sem ela, a do núcleo", async () => {
    const versaoAnunciada = async (spec: { version?: string }) => {
      const server = createMcpServer({ name: "teste", instructions: "x", tools: [eco], ...spec }, CONFIG);
      const client = new Client({ name: "cliente", version: "0" });
      const [a, b] = InMemoryTransport.createLinkedPair();
      await Promise.all([server.connect(a), client.connect(b)]);
      const versao = client.getServerVersion()?.version;
      await client.close();
      return versao;
    };
    expect(await versaoAnunciada({ version: "1.2.3" })).toBe("1.2.3");
    expect(await versaoAnunciada({})).toBe(VERSION);
  });

  it("VERSION é a do package.json do núcleo", () => {
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    expect(VERSION).toBe(pkg.version);
  });
});
