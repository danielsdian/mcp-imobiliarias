import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import type { FetchLike } from "@mcp-imobiliarias/core/http.js";
import { arboSearch, fotoUrls, resumirImovel } from "../src/client.js";
import type { CrmConfig } from "../src/config.js";
import { createCrmServer } from "../src/server.js";
import { COMMON, routeFetch } from "../../../test-utils/helpers.js";

const CRM_CONFIG: CrmConfig = {
  ...COMMON,
  imoveisToken: "arbo-imoveis-token",
  leadsToken: "arbo-leads-token",
  imoveisBaseUrl: "https://arbo.exemplo.test/api",
  leadsBaseUrl: "https://leads.exemplo.test/production",
};

async function connect(fetch: FetchLike, config: CrmConfig = CRM_CONFIG) {
  const server = createCrmServer(config, fetch);
  const client = new Client({ name: "teste", version: "0.0.0" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  return client;
}

const text = (r: Awaited<ReturnType<Client["callTool"]>>) => (r.content as Array<{ text: string }>)[0].text;

const FOTOS = [
  { url: "https://img.test/2.jpg", ordem: 2, principal: false },
  { url: "https://img.test/3.jpg", ordem: 3, principal: false },
  { url: "https://img.test/capa.jpg", ordem: 5, principal: true },
  { url: "https://img.test/1.jpg", ordem: 1, principal: false },
];

const IMOVEL = {
  ref_id: 555,
  codigo: "AP123",
  codigo_origem: "ERP-987",
  prop_id: 9917,
  titulo: "Apartamento no Centro",
  descricao: "Lindo apartamento ".repeat(60),
  end_logradouro: "Rua Exemplo",
  end_cidade: "São Paulo",
  valor_aluguel: 2500,
  fotos: FOTOS,
};

describe("funções auxiliares do CRM", () => {
  it("arboSearch remove vazios e devolve undefined sem filtros", () => {
    expect(arboSearch({ a: 1, b: undefined, c: "", d: false })).toBe('{"a":1,"d":false}');
    expect(arboSearch({ a: undefined })).toBeUndefined();
  });

  it("fotoUrls põe a principal primeiro e ordena o resto", () => {
    expect(fotoUrls(FOTOS)).toEqual([
      "https://img.test/capa.jpg",
      "https://img.test/1.jpg",
      "https://img.test/2.jpg",
      "https://img.test/3.jpg",
    ]);
    expect(fotoUrls(undefined)).toEqual([]);
  });

  it("resumirImovel encurta a descrição e limita as fotos", () => {
    const r = resumirImovel(IMOVEL);
    expect((r.descricao as string).length).toBeLessThan(500);
    expect(r.descricao).toContain("detalhar_imovel_crm");
    expect(r.fotos).toHaveLength(3);
    expect(r.total_fotos).toBe(4);
    expect(r.codigo_origem).toBe("ERP-987");
  });
});

describe("ferramentas do CRM", () => {
  it("liga só as ferramentas das APIs com token", async () => {
    const soImoveis = await connect(routeFetch([]), { ...CRM_CONFIG, leadsToken: undefined });
    const names = (await soImoveis.listTools()).tools.map((t) => t.name);
    expect(names).toHaveLength(8);
    expect(names).not.toContain("listar_leads_crm");

    const soLeads = await connect(routeFetch([]), { ...CRM_CONFIG, imoveisToken: undefined });
    expect((await soLeads.listTools()).tools.map((t) => t.name).sort()).toEqual(["detalhar_lead_crm", "listar_leads_crm"]);

    const all = (await (await connect(routeFetch([]))).listTools()).tools;
    expect(all).toHaveLength(8 + 2);
    expect(all.every((t) => t.annotations?.readOnlyHint === true)).toBe(true);
  });

  it("buscar_imoveis_crm envia filtros e token, e resume a resposta", async () => {
    const fetch = routeFetch([[/\/api\/imoveis\?/, { page: 1, perPage: 20, lastPage: 1, total: 1, data: [IMOVEL] }]]);
    const client = await connect(fetch);
    const r = await client.callTool({ name: "buscar_imoveis_crm", arguments: { codigoOrigem: "ERP-987", perPage: 20 } });

    const [url, init] = fetch.mock.calls[0];
    const u = new URL(url);
    expect(u.origin + u.pathname).toBe("https://arbo.exemplo.test/api/imoveis");
    expect(JSON.parse(u.searchParams.get("search")!)).toEqual({ codigo_origem: "ERP-987", ativo: true });
    expect(u.searchParams.get("perPage")).toBe("20");
    expect(init?.method).toBe("GET");
    expect(init?.headers).toMatchObject({ Authorization: "arbo-imoveis-token" });

    const body = JSON.parse(text(r));
    expect(body.total).toBe(1);
    expect(body.data[0].fotos[0]).toBe("https://img.test/capa.jpg");
    expect(body.data[0].total_fotos).toBe(4);
  });

  it("detalhar_imovel_crm devolve descrição completa e todas as fotos", async () => {
    const client = await connect(routeFetch([[/\/api\/imoveis\/555$/, IMOVEL]]));
    const body = JSON.parse(text(await client.callTool({ name: "detalhar_imovel_crm", arguments: { id: 555 } })));
    expect(body.descricao).toBe(IMOVEL.descricao);
    expect(body.fotos).toHaveLength(4);
  });

  it("recusa ids que tentam sair da rota", async () => {
    const fetch = routeFetch([]);
    const client = await connect(fetch);
    const r = await client.callTool({ name: "detalhar_imovel_crm", arguments: { id: "../leads" } });
    expect(r.isError).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("detalhar_proprietario_crm mascara CPF e RG", async () => {
    const client = await connect(
      routeFetch([
        [
          /\/proprietarios\/9917$/,
          [{ id: 1, nome: "Fulano", cpf: "52998224725", rg: "123456789", email: "f@x.test", telefones: [{ numero: "19987654321" }] }],
        ],
      ]),
    );
    const out = text(await client.callTool({ name: "detalhar_proprietario_crm", arguments: { propId: 9917 } }));
    expect(out).toContain("***.982.247-**");
    expect(out).not.toContain("52998224725");
    expect(out).not.toContain("123456789");
    expect(out).toContain("19987654321");
  });

  it("listar_bairros_crm usa a rota por cidade", async () => {
    const fetch = routeFetch([[/\/bairros\/S%C3%A3o%20Paulo$/, [{ bairro: "Centro", total: 3 }]]]);
    const client = await connect(fetch);
    const r = await client.callTool({ name: "listar_bairros_crm", arguments: { cidade: "São Paulo" } });
    expect(r.isError).toBeFalsy();
  });

  it("listar_leads_crm usa a API de leads com o token próprio", async () => {
    const fetch = routeFetch([[/\/production\/leads\?/, { data: [{ id: 1, nome: "Maria" }], total: 1 }]]);
    const client = await connect(fetch);
    await client.callTool({ name: "listar_leads_crm", arguments: { telefone: "19999990000", perPage: 50 } });
    const [url, init] = fetch.mock.calls[0];
    const u = new URL(url);
    expect(u.host).toBe("leads.exemplo.test");
    expect(JSON.parse(u.searchParams.get("search")!)).toEqual({ telefone: "19999990000" });
    expect(init?.headers).toMatchObject({ Authorization: "arbo-leads-token" });
  });

  it("perPage acima de 100 é recusado", async () => {
    const client = await connect(routeFetch([]));
    const r = await client.callTool({ name: "listar_leads_crm", arguments: { perPage: 500 } });
    expect(r.isError).toBe(true);
  });
});
