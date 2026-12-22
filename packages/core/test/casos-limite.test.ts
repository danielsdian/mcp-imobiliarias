// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/** Casos de borda do núcleo que os testes de cada módulo não alcançam. */

import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { request as httpRequest } from "node:http";
import type { AddressInfo } from "node:net";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { McpServer } from "@modelcontextprotocol/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ConfigError, httpsUrl } from "../src/config.js";
import { AuditoriaEscrita } from "../src/escrita.js";
import { criarHandlerHttp, escutar, metadadosRecurso } from "../src/http-server.js";
import { isValidCnpj, MASK, maskSensitive } from "../src/mask.js";
import type { OAuthConfig } from "../src/oauth.js";
import {
  AVISO_FORA_DO_FORMATO,
  enxugarEsquema,
  enxugarFerramenta,
  formatResult,
  limitarResultado,
  makeHandler,
} from "../src/server.js";
import { normalizarTelefone } from "../src/telefone.js";
import type { ToolDefinition } from "../src/tool.js";

const CONFIG = { timeoutMs: 1000, maxResponseChars: 40, maskSensitive: true };

describe("config", () => {
  it("httpsUrl recusa texto que não é URL", () => {
    expect(() => httpsUrl("MCP_X", "não é url", "")).toThrow(new ConfigError('MCP_X inválida: "não é url".'));
  });
});

describe("telefone", () => {
  it("número que não fica com 55 + DDD + assinante é comparado inteiro", () => {
    expect(normalizarTelefone("+55 1234-5678")).toEqual({ chave: "5512345678", semDdd: false });
    expect(normalizarTelefone("1234 5678 9012")).toEqual({ chave: "123456789012", semDdd: false });
  });
});

describe("máscara", () => {
  it("CNPJ cujo primeiro dígito verificador sai do resto menor que 2", () => {
    expect(isValidCnpj("11.222.333/0005-05")).toBe(true);
    expect(isValidCnpj("11.222.333/0005-15")).toBe(false);
  });

  it("segredo nulo ou vazio fica como está; preenchido vira máscara", () => {
    expect(maskSensitive({ st_senha: null, st_token: "", apikey: "abc" })).toEqual({
      st_senha: null,
      st_token: "",
      apikey: MASK,
    });
  });

  it("listas de textos e números herdam o tipo do campo pai", () => {
    expect(
      maskSensitive({
        st_senha: ["abc", ""],
        st_cpf: ["52998224725", 52998224725],
        st_conta: ["123456", 123456, "12"],
        st_token: [99],
        id_qualquer: [7],
      }),
    ).toEqual({
      st_senha: [MASK, ""],
      st_cpf: ["***.982.247-**", "***.982.247-**"],
      st_conta: ["****56", "****56", MASK],
      st_token: [MASK],
      id_qualquer: [7],
    });
  });
});

describe("formatResult e makeHandler", () => {
  it("trunca texto e listas cujo primeiro registro já passa do limite", () => {
    expect(formatResult("x".repeat(60), CONFIG)).toMatch(/^"x{39}\n\[Resposta truncada em 40 caracteres\. /);
    const grande = [{ texto: "y".repeat(100) }];
    expect(formatResult(grande, CONFIG)).toMatch(/^\[\{"texto":"y{29}\n\[Resposta truncada em 40 caracteres\. /);
    expect(formatResult({ itens: [{ t: "z".repeat(10) }, { t: "z".repeat(30) }] }, CONFIG)).toContain(
      ": 1 de 2 registros",
    );
  });

  const comSaida = (valor: unknown): ToolDefinition => ({
    name: "saida",
    title: "Saída",
    description: "Teste.",
    inputShape: {},
    outputShape: { itens: z.array(z.unknown()).optional() },
    run: async () => valor,
  });

  it("structuredContent embrulha listas e valores simples", async () => {
    const cfg = { ...CONFIG, maxResponseChars: 1000 };
    expect((await makeHandler(comSaida([1, 2]), cfg)({})).structuredContent).toEqual({ itens: [1, 2] });
    expect((await makeHandler(comSaida(42), cfg)({})).structuredContent).toEqual({ resultado: 42 });
    expect((await makeHandler(comSaida({ a: 1 }), cfg)({})).structuredContent).toEqual({ a: 1 });
  });

  it("structuredContent é cortado em registros inteiros, como o texto, e leva o aviso", async () => {
    const lista = Array.from({ length: 20 }, (_, i) => ({ id: i, nome: "x".repeat(10) }));
    const r = await makeHandler(comSaida(lista), { ...CONFIG, maxResponseChars: 120 })({});
    const sc = r.structuredContent as { itens: unknown[]; aviso: string };
    expect(sc.itens.length).toBeGreaterThan(0);
    expect(sc.itens.length).toBeLessThan(20);
    expect(sc.aviso).toBe(
      `[Resposta truncada em 120 caracteres: ${sc.itens.length} de 20 registros. Refine os filtros ou pagine.]`,
    );
    expect((r.content as Array<{ text: string }>)[0].text).toBe(`${JSON.stringify(sc.itens)}\n${sc.aviso}`);
  });

  it("sem lista para cortar, o texto é cortado e o structuredContent segue inteiro, sem aviso", async () => {
    const valor = { texto: "z".repeat(200) };
    const r = await makeHandler(comSaida(valor), { ...CONFIG, maxResponseChars: 50 })({});
    expect(r.structuredContent).toEqual(valor);
    expect(limitarResultado(valor, 50)).toEqual({ valor, aviso: expect.stringContaining("truncada em 50") });
  });

  it("structuredContent fora do outputSchema vira só o aviso; sem um aviso aceito, segue como veio", async () => {
    const cfg = { ...CONFIG, maxResponseChars: 1000 };
    expect((await makeHandler(comSaida({ itens: "não é lista" }), cfg)({})).structuredContent).toEqual({
      aviso: AVISO_FORA_DO_FORMATO,
    });
    const exigente: ToolDefinition = { ...comSaida({ a: 1 }), outputShape: { b: z.string() } };
    expect((await makeHandler(exigente, cfg)({})).structuredContent).toEqual({ a: 1 });
  });

  it("enxugarEsquema tira additionalProperties vazio e propertyNames string, mas não false", () => {
    expect(
      enxugarEsquema({
        type: "object",
        propertyNames: { type: "string" },
        additionalProperties: {},
        properties: { a: { type: "object", additionalProperties: false } },
      }),
    ).toEqual({ type: "object", properties: { a: { type: "object", additionalProperties: false } } });
  });

  it("erro que não é Error vira texto; sem máscara, a mensagem passa intacta", async () => {
    const falha = (erro: unknown): ToolDefinition => ({
      ...comSaida(null),
      run: async () => {
        throw erro;
      },
    });
    const r = await makeHandler(falha("texto puro"), CONFIG)({});
    expect(r).toEqual({ isError: true, content: [{ type: "text", text: "texto puro" }] });
    const cpf = "529.982.247-25";
    const semMascara = await makeHandler(falha(new Error(cpf)), { ...CONFIG, maskSensitive: false })({});
    expect(semMascara.content).toEqual([{ type: "text", text: cpf }]);
  });

  it("enxugarFerramenta mantém título diferente, execução opcional e ferramenta sem anotações", () => {
    expect(
      enxugarFerramenta({
        title: "A",
        annotations: { title: "B", readOnlyHint: true },
        execution: { taskSupport: "optional" },
        inputSchema: {},
        outputSchema: { $schema: "x", type: "object" },
      }),
    ).toEqual({
      title: "A",
      annotations: { title: "B", readOnlyHint: true },
      execution: { taskSupport: "optional" },
      inputSchema: {},
      outputSchema: { type: "object" },
    });
    expect(enxugarFerramenta({ inputSchema: [{ $schema: "x" }] })).toEqual({ inputSchema: [{}] });
    expect(enxugarFerramenta({ inputSchema: { a: null } }).annotations).toBeUndefined();
  });
});

describe("auditoria em arquivo", () => {
  it("sem anexador próprio, acrescenta a linha num arquivo só do dono", () => {
    const pasta = mkdtempSync(join(tmpdir(), "auditoria-"));
    try {
      const arquivo = join(pasta, "auditoria.jsonl");
      const linhas: string[] = [];
      const a = new AuditoriaEscrita("teste", undefined, arquivo, (l) => linhas.push(l));
      a.registrar({ evento: "previa", ferramenta: "f", metodo: "POST", rota: "/x" });
      a.registrar({ evento: "sucesso", ferramenta: "f", metodo: "POST", rota: "/x" });
      const gravado = readFileSync(arquivo, "utf8").trim().split("\n");
      expect(gravado).toEqual(linhas);
      expect(statSync(arquivo).mode & 0o777).toBe(0o600);
    } finally {
      rmSync(pasta, { recursive: true, force: true });
    }
  });
});

describe("HTTP: metadados e servidor node", () => {
  const oauth: OAuthConfig = {
    recurso: new URL("https://mcp.exemplo.com.br/erp/mcp"),
    emissor: "https://login.exemplo.com.br/",
    audiencia: "https://mcp.exemplo.com.br/erp/mcp",
    usuarios: ["a"],
    escopos: ["mcp"],
  };
  const criar = () => new McpServer({ name: "t", version: "0" });

  it("anuncia os escopos exigidos e só aceita GET nos metadados", async () => {
    expect(metadadosRecurso(oauth, "erp")).toMatchObject({ scopes_supported: ["mcp"] });
    const h = criarHandlerHttp({ nome: "t", criar, oauth });
    const r = await h(new Request("http://interno/.well-known/oauth-protected-resource", { method: "POST" }));
    expect(r.status).toBe(405);
    expect(r.headers.get("allow")).toBe("GET");
  });

  let porta: number;
  let fechar: () => Promise<void>;
  let log: ReturnType<typeof vi.spyOn>;
  beforeAll(async () => {
    log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const servidor = await escutar({ nome: "t", criar, oauth }, 0, "127.0.0.1");
    porta = (servidor.address() as AddressInfo).port;
    fechar = () => new Promise((ok) => servidor.close(() => ok()));
  });
  afterAll(async () => {
    await fechar();
    log.mockRestore();
  });

  const pedir = (method: string, caminho: string, headers: Record<string, string | string[]> = {}) =>
    new Promise<{ status: number; corpo: string }>((ok, falha) => {
      const req = httpRequest({ host: "127.0.0.1", port: porta, method, path: caminho, headers }, (res) => {
        let corpo = "";
        res.on("data", (c) => {
          corpo += c;
        });
        res.on("end", () => ok({ status: res.statusCode ?? 0, corpo }));
      });
      req.on("error", falha);
      req.end();
    });

  it("cabeçalhos repetidos chegam ao handler e o log agrupa a rota dos metadados", async () => {
    const r = await pedir("GET", "/.well-known/oauth-protected-resource/erp/mcp?x=1", {
      "set-cookie": ["a=1", "b=2"],
    });
    expect(r.status).toBe(200);
    expect(JSON.parse(r.corpo).resource).toBe("https://mcp.exemplo.com.br/erp/mcp");
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/^\[t\] GET \/\.well-known\/oauth-protected-resource 200 /));
  });

  it("método que o fetch não aceita vira 500 sem derrubar o servidor; healthz não vai para o log", async () => {
    log.mockClear();
    const r = await pedir("TRACE", "/mcp");
    expect(r.status).toBe(500);
    expect(log).toHaveBeenCalledWith("[t] falha ao atender: TypeError");
    log.mockClear();
    expect((await pedir("GET", "/healthz")).status).toBe(200);
    expect(log).not.toHaveBeenCalled();
  });

  it("requisição HTTP/1.0 sem Host é atendida com localhost como base", async () => {
    const resposta = await new Promise<string>((ok, falha) => {
      const s = connect(porta, "127.0.0.1", () => s.end("GET /healthz HTTP/1.0\r\n\r\n"));
      let dados = "";
      s.on("data", (c) => {
        dados += c;
      });
      s.on("end", () => ok(dados));
      s.on("error", falha);
    });
    expect(resposta).toMatch(/^HTTP\/1\.\d 200/);
    expect(resposta.endsWith("ok")).toBe(true);
  });
});
