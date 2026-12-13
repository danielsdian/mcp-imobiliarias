import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import { formatResult } from "@mcp-imobiliarias/core/server.js";
import { createErpServer } from "../src/server.js";
import { SUPERLOGICA_TOOLS as TOOLS, toSuperlogicaDate } from "../src/tools.js";
import { mockFetch } from "../../../test-utils/helpers.js";
import { ERP_CONFIG } from "./fixtures.js";

async function connect(fetch: ReturnType<typeof mockFetch>, config = ERP_CONFIG) {
  const server = createErpServer(config, fetch);
  const client = new Client({ name: "teste", version: "0.0.0" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  return client;
}

function text(result: Awaited<ReturnType<Client["callTool"]>>): string {
  return (result.content as Array<{ type: string; text: string }>)[0].text;
}

describe("servidor MCP", () => {
  it("lista todas as ferramentas, todas somente leitura", async () => {
    const client = await connect(mockFetch([]));
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(TOOLS.map((t) => t.name).sort());
    for (const tool of tools) {
      expect(tool.annotations?.readOnlyHint).toBe(true);
      expect(tool.annotations?.destructiveHint).toBe(false);
    }
  });

  it("listar_contratos traduz argumentos para os parâmetros da API e mascara a resposta", async () => {
    const fetch = mockFetch([{ id_contrato_con: 7, inquilino: { st_cpf_pes: "52998224725", st_nome_pes: "Fulano" } }]);
    const client = await connect(fetch);
    const result = await client.callTool({
      name: "listar_contratos",
      arguments: { status: "ativos", incluirInquilinos: true, imoveis: [10, 11], proprietarios: [3, 4] },
    });

    const url = new URL(fetch.mock.calls[0][0]);
    expect(url.pathname).toBe("/imobiliaria/api/contratos");
    expect(url.searchParams.get("comStatus")).toBe("ativos");
    expect(url.searchParams.get("comDadosDosInquilino")).toBe("1");
    expect(url.searchParams.get("PROPRIETARIOS")).toBe("3,4");
    expect(url.searchParams.getAll("idImoveis[]")).toEqual(["10", "11"]);

    const body = text(result);
    expect(body).toContain("***.982.247-**");
    expect(body).not.toContain("52998224725");
    expect(body).toContain("Fulano");
  });

  it("listar_encargos_imovel exige o ID do imóvel", async () => {
    const fetch = mockFetch([]);
    const client = await connect(fetch);
    const result = await client.callTool({ name: "listar_encargos_imovel", arguments: {} });
    expect(result.isError).toBe(true);
    expect(fetch).not.toHaveBeenCalled();

    await client.callTool({ name: "listar_encargos_imovel", arguments: { idImovel: 42 } });
    expect(new URL(fetch.mock.calls[0][0]).searchParams.get("id_imovel_imo")).toBe("42");
  });

  it("listar_despesas_contrato valida datas", async () => {
    const fetch = mockFetch([]);
    const client = await connect(fetch);
    const bad = await client.callTool({ name: "listar_despesas_contrato", arguments: { dataInicio: "ontem" } });
    expect(bad.isError).toBe(true);

    await client.callTool({
      name: "listar_despesas_contrato",
      arguments: { idContrato: 5, dataInicio: "01/11/2026", dataFim: "30/11/2026" },
    });
    const url = new URL(fetch.mock.calls[0][0]);
    expect(url.pathname).toBe("/imobiliaria/api/despesas");
    expect(url.searchParams.get("dtInicio")).toBe("11/01/2026");
    expect(url.searchParams.get("dtFim")).toBe("11/30/2026");
    expect(url.searchParams.get("id_contrato_con")).toBe("5");
  });

  it("devolve erros da API como isError, com documentos mascarados", async () => {
    const client = await connect(mockFetch("Pessoa 529.982.247-25 sem permissão", { status: 403 }));
    const result = await client.callTool({ name: "listar_imoveis", arguments: {} });
    expect(result.isError).toBe(true);
    expect(text(result)).toContain("HTTP 403");
    expect(text(result)).toContain("***.982.247-**");
  });

  it("todas as ferramentas chamam apenas rotas GET permitidas", async () => {
    const fetch = mockFetch([]);
    const client = await connect(fetch);
    const required: Record<string, Record<string, unknown>> = {
      historico_contrato: { id: 1 },
      listar_encargos_imovel: { idImovel: 1 },
    };
    for (const tool of TOOLS) {
      const r = await client.callTool({ name: tool.name, arguments: required[tool.name] ?? {} });
      expect(r.isError, tool.name).toBeFalsy();
    }
    expect(fetch).toHaveBeenCalledTimes(TOOLS.length);
    for (const [, init] of fetch.mock.calls) expect(init?.method).toBe("GET");
  });
});

describe("toSuperlogicaDate", () => {
  it("converte para MM/DD/AAAA", () => {
    expect(toSuperlogicaDate("2026-11-05")).toBe("11/05/2026");
    expect(toSuperlogicaDate("05/11/2026")).toBe("11/05/2026");
    expect(toSuperlogicaDate(undefined)).toBeUndefined();
  });
});

describe("formatResult", () => {
  it("trunca respostas grandes com aviso", () => {
    const data = Array.from({ length: 500 }, (_, i) => ({ id: i, descricao: "x".repeat(50) }));
    const out = formatResult(data, { maskSensitive: true, maxResponseChars: 1_000 });
    expect(out.length).toBeLessThan(1_300);
    expect(out).toContain("Resposta truncada");
    expect(out).toContain("500 registros");
  });
});
