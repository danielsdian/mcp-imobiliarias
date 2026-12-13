// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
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
    expect(url.searchParams.get("comDadosDosInquilinos")).toBe("1");
    // Dados não pedidos ficam desligados (a API inclui tudo por padrão).
    expect(url.searchParams.get("comDadosDosProprietarios")).toBe("0");
    expect(url.searchParams.get("comDadosDosImoveis")).toBe("0");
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
      consultar_extrato_caixa: { dataInicio: "01/11/2026", dataFim: "30/11/2026" },
      detalhar_manutencao: { dado: "historico" },
      detalhar_vistoria: { dado: "historico" },
    };
    for (const tool of TOOLS) {
      const r = await client.callTool({ name: tool.name, arguments: required[tool.name] ?? {} });
      expect(r.isError, tool.name).toBeFalsy();
    }
    expect(fetch).toHaveBeenCalledTimes(TOOLS.length);
    for (const [, init] of fetch.mock.calls) expect(init?.method).toBe("GET");
  });
});

describe("ferramentas financeiras", () => {
  it("listar_cobrancas filtra por contrato e cliente na API Imobiliárias", async () => {
    const fetch = mockFetch([]);
    const client = await connect(fetch);
    await client.callTool({
      name: "listar_cobrancas",
      arguments: { status: "pendentes", idContrato: 456, idCliente: 9, dataInicio: "2026-11-01", dataFim: "30/11/2026" },
    });
    const url = new URL(fetch.mock.calls[0][0]);
    expect(url.origin + url.pathname).toBe("https://api.exemplo.test/imobiliaria/api/cobrancas");
    expect(url.searchParams.get("status")).toBe("pendentes");
    expect(url.searchParams.get("idLabel")).toBe("456");
    expect(url.searchParams.get("todasDoClienteComId")).toBe("9");
    expect(url.searchParams.get("dtInicio")).toBe("11/01/2026");
    expect(url.searchParams.get("dtFim")).toBe("11/30/2026");
  });

  it("listar_inadimplencia usa a API Financeiro com os mesmos tokens", async () => {
    const fetch = mockFetch([{ st_nome_sac: "Fulano", recebimento: [{ vl_emitido_recb: "1500.00" }] }]);
    const client = await connect(fetch);
    const r = await client.callTool({ name: "listar_inadimplencia", arguments: { pagina: 2, itensPorPagina: 5 } });
    const [rawUrl, init] = fetch.mock.calls[0];
    const url = new URL(rawUrl);
    expect(url.origin + url.pathname).toBe("https://api.exemplo.test/v2/financeiro/inadimplencia");
    expect(url.searchParams.get("apenasColunasPrincipais")).toBe("1");
    expect(url.searchParams.get("pagina")).toBe("2");
    expect((init?.headers as Record<string, string>).app_token).toBe(ERP_CONFIG.appToken);
    expect(text(r)).toContain("1500.00");
  });

  it("consultar_extrato_caixa exige período e pagina localmente", async () => {
    const lancamentos = Array.from({ length: 250 }, (_, i) => ({ id_mov: i + 1, vl_valor_mov: "10.00" }));
    const fetch = mockFetch(lancamentos);
    const client = await connect(fetch);

    const semPeriodo = await client.callTool({ name: "consultar_extrato_caixa", arguments: {} });
    expect(semPeriodo.isError).toBe(true);
    expect(fetch).not.toHaveBeenCalled();

    const r = await client.callTool({
      name: "consultar_extrato_caixa",
      arguments: { dataInicio: "01/11/2026", dataFim: "30/11/2026", tipo: "debitos", idConta: 3, pagina: 3 },
    });
    const url = new URL(fetch.mock.calls[0][0]);
    expect(url.pathname).toBe("/v2/financeiro/caixa");
    expect(url.searchParams.get("flcreditodebito")).toBe("2");
    expect(url.searchParams.get("idConta")).toBe("3");
    expect(url.searchParams.get("dtInicio")).toBe("11/01/2026");
    const page = JSON.parse(text(r));
    expect(page).toMatchObject({ total: 250, pagina: 3, itensPorPagina: 100, totalDePaginas: 3 });
    expect(page.itens).toHaveLength(50);
    expect(page.itens[0].id_mov).toBe(201);
  });

  it("listar_contas_bancarias mascara agência e conta", async () => {
    const fetch = mockFetch([
      {
        id_contabanco_cb: 3,
        id_conta_cb: 12,
        st_descricao_cb: "Banco X",
        st_agenciabanco_cb: "7785-2",
        st_numero_agb: "7785",
        st_conta_cb: "987654-3",
      },
    ]);
    const client = await connect(fetch);
    const r = await client.callTool({ name: "listar_contas_bancarias", arguments: {} });
    expect(new URL(fetch.mock.calls[0][0]).pathname).toBe("/v2/financeiro/contabancos");
    const body = text(r);
    expect(body).toContain("Banco X");
    expect(body).not.toContain("987654-3");
    expect(body).not.toContain("7785");
    // IDs internos ficam visíveis: são o que consultar_saldo_caixa e o extrato recebem em idConta.
    expect(JSON.parse(body)[0]).toMatchObject({ id_contabanco_cb: 3, id_conta_cb: 12 });
  });
});

describe("cadastro de pessoas", () => {
  const PESSOA = {
    id_pessoa_pes: "35",
    st_nome_pes: "Maria Exemplo",
    st_cnpj_pes: "529.982.247-25",
    st_rg_pes: "12.345.678-9",
    st_email_pes: "maria@exemplo.com.br",
    st_celular_pes: "11900000000",
    st_cpf_coj: "52998224725",
    st_agencia_pes: "1234",
    st_conta_pes: "98765-4",
  };

  it.each([
    ["listar_pessoas", "/imobiliaria/api/pessoas"],
    ["listar_proprietarios", "/imobiliaria/api/proprietarios"],
    ["listar_inquilinos", "/imobiliaria/api/locatarios"],
    ["listar_fiadores", "/imobiliaria/api/fiadores"],
    ["listar_corretores", "/imobiliaria/api/corretores"],
  ])("%s chama %s com busca e paginação e mascara documentos e banco", async (name, path) => {
    const fetch = mockFetch([PESSOA]);
    const client = await connect(fetch);
    const r = await client.callTool({ name, arguments: { pesquisa: "Maria", pagina: 2, itensPorPagina: 20 } });

    const url = new URL(fetch.mock.calls[0][0]);
    expect(url.pathname).toBe(path);
    expect(url.searchParams.get("pesquisa")).toBe("Maria");
    expect(url.searchParams.get("pagina")).toBe("2");
    expect(url.searchParams.get("itensPorPagina")).toBe("20");

    const body = text(r);
    expect(body).toContain("Maria Exemplo");
    expect(body).toContain("maria@exemplo.com.br");
    for (const segredo of ["529.982.247-25", "52998224725", "12.345.678-9", "98765-4", '"1234"']) {
      expect(body).not.toContain(segredo);
    }
  });

  it("traz só as colunas principais por padrão e tudo com completo=true", async () => {
    const extra = { ...PESSOA, st_profissao_pes: "Vendedora", st_cidade_pes: "Cidade Exemplo" };
    const resumo = JSON.parse(text(await (await connect(mockFetch([extra]))).callTool({ name: "listar_pessoas", arguments: {} })));
    expect(Object.keys(resumo[0]).sort()).toEqual(
      ["id_pessoa_pes", "st_nome_pes", "st_cnpj_pes", "st_email_pes", "st_celular_pes", "st_cidade_pes"].sort(),
    );
    expect(resumo[0].st_cnpj_pes).toBe("***.982.247-**");

    const completo = JSON.parse(
      text(await (await connect(mockFetch([extra]))).callTool({ name: "listar_pessoas", arguments: { completo: true } })),
    );
    expect(completo[0].st_profissao_pes).toBe("Vendedora");
    expect(completo[0].st_rg_pes).not.toBe("12.345.678-9");
  });

  it("aplica as colunas principais também no formato embrulhado da API real ({ status, data })", async () => {
    const fetch = mockFetch({ status: "200", session: "abc", data: [{ ...PESSOA, st_profissao_pes: "Vendedora", contratos: [{ id: 1 }] }] });
    const r = JSON.parse(text(await (await connect(fetch)).callTool({ name: "listar_proprietarios", arguments: {} })));
    expect(r.status).toBe("200");
    expect(r.session).toBeUndefined();
    expect(r.data[0].st_nome_pes).toBe("Maria Exemplo");
    expect(r.data[0].st_profissao_pes).toBeUndefined();
    expect(r.data[0].contratos).toBeUndefined();
  });

  it("busca uma pessoa pelo ID e rejeita pesquisa vazia", async () => {
    const fetch = mockFetch([PESSOA]);
    const client = await connect(fetch);
    await client.callTool({ name: "listar_proprietarios", arguments: { id: 35 } });
    expect(new URL(fetch.mock.calls[0][0]).searchParams.get("id")).toBe("35");

    const bad = await client.callTool({ name: "listar_inquilinos", arguments: { pesquisa: "" } });
    expect(bad.isError).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe("listar_manutencoes", () => {
  const chamado = (i: number, imovel = "183") => ({
    id_manutencao_man: String(i),
    id_imovel_imo: imovel,
    st_descricao_man: `Chamado ${i}`,
    st_cartorio_imo: "Cartório Exemplo",
    detalhes_formatado: "<span>html</span>",
  });

  it("pede sempre a página 1 com muitos itens e pagina no conector", async () => {
    const fetch = mockFetch({ status: "200", data: Array.from({ length: 45 }, (_, i) => chamado(i + 1)) });
    const client = await connect(fetch);
    const r = JSON.parse(text(await client.callTool({ name: "listar_manutencoes", arguments: { pagina: 3 } })));

    const url = new URL(fetch.mock.calls[0][0]);
    expect(url.searchParams.get("pagina")).toBe("1");
    expect(url.searchParams.get("itensPorPagina")).toBe("500");
    expect(r.data).toMatchObject({ total: 45, pagina: 3, itensPorPagina: 20, totalDePaginas: 3 });
    expect(r.data.itens).toHaveLength(5);
    expect(r.data.itens[0]).toEqual({ id_manutencao_man: "41", id_imovel_imo: "183", st_descricao_man: "Chamado 41" });
  });

  it("filtra por imóvel no conector, porque a API ignora o filtro, e traz tudo com completo=true", async () => {
    const fetch = mockFetch({ status: "200", data: [chamado(1, "35"), chamado(2, "183"), chamado(3, "128")] });
    const client = await connect(fetch);
    const r = JSON.parse(text(await client.callTool({ name: "listar_manutencoes", arguments: { idImovel: 183, completo: true } })));
    expect(r.data.total).toBe(1);
    expect(r.data.itens[0].id_manutencao_man).toBe("2");
    expect(r.data.itens[0].st_cartorio_imo).toBe("Cartório Exemplo");
  });
});

describe("listar_repasses", () => {
  it("traduz os filtros testados com a API real e oculta nomes e documento do pagador", async () => {
    const fetch = mockFetch([
      {
        id_imovel_imo: "183",
        st_identificador_imo: "AP0038",
        vl_valor_imod: "1500.00",
        fl_status_imod: "0",
        id_repasse_rep: "",
        id_proprietariocredito_imod: "35",
        nome_proprietariocredito_imod: "Maria Exemplo",
        nome_proprietariodebito_imod: "João Exemplo",
        st_cpfcnpjpagadororiginal_imod: "11444777000161",
      },
    ]);
    const client = await connect(fetch);
    const r = await client.callTool({
      name: "listar_repasses",
      arguments: {
        apenasNaoRepassados: true,
        status: "pendentes",
        semBoleto: true,
        idImovel: 183,
        idContrato: 348,
        proprietariosSemContrato: [3, 4],
        dataInicio: "01/12/2026",
        itensPorPagina: 50,
      },
    });

    const url = new URL(fetch.mock.calls[0][0]);
    expect(url.pathname).toBe("/imobiliaria/api/imoveisdespesa");
    expect(url.searchParams.get("apenasNaoRepassadas")).toBe("1");
    expect(url.searchParams.get("status")).toBe("pendentes");
    expect(url.searchParams.get("SOMENTE_SEM_BOLETO")).toBe("1");
    expect(url.searchParams.get("ID_IMOVEL_IMO")).toBe("183");
    expect(url.searchParams.get("ID_CONTRATO_CON")).toBe("348");
    expect(url.searchParams.get("IDS_PROPRIETARIOS_SEM_CONTRATO")).toBe("3,4");
    expect(url.searchParams.get("dtInicio")).toBe("12/01/2026");
    expect(url.searchParams.get("itensPorPagina")).toBe("50");
    // Filtro sem efeito na API real: não deve ser enviado.
    expect(url.searchParams.has("SOMENTE_PENDENTE_REPASSAR")).toBe(false);

    const body = text(r);
    expect(body).toContain("AP0038");
    expect(body).toContain('"id_proprietariocredito_imod":"35"');
    for (const oculto of ["Maria Exemplo", "João Exemplo", "11444777000161"]) {
      expect(body).not.toContain(oculto);
    }
  });

  it("sem filtros não envia apenasNaoRepassadas nem SOMENTE_SEM_BOLETO", async () => {
    const fetch = mockFetch([]);
    const client = await connect(fetch);
    await client.callTool({ name: "listar_repasses", arguments: { apenasNaoRepassados: false } });
    const url = new URL(fetch.mock.calls[0][0]);
    expect(url.searchParams.has("apenasNaoRepassadas")).toBe(false);
    expect(url.searchParams.has("SOMENTE_SEM_BOLETO")).toBe(false);
  });
});

describe("detalhes de manutenções e vistorias", () => {
  it.each([
    ["detalhar_manutencao", { dado: "historico", idManutencao: 9 }, "/imobiliaria/api/manutencoes/historico"],
    ["detalhar_manutencao", { dado: "fornecedores" }, "/imobiliaria/api/manutencoes/fornecedores"],
    ["detalhar_manutencao", { dado: "orcamentos", idManutencao: 9 }, "/imobiliaria/api/manutencoes/orcamentos"],
    ["detalhar_vistoria", { dado: "modelos" }, "/imobiliaria/api/vistorias/modelos"],
    ["detalhar_vistoria", { dado: "historico", idVistoria: 4 }, "/imobiliaria/api/vistorias/historico"],
    ["listar_despesas_imoveis_vagos_detalhado", { idImovel: 183 }, "/imobiliaria/api/imoveisdespesa/listar"],
  ])("%s %j chama %s", async (name, args, path) => {
    const fetch = mockFetch([]);
    const client = await connect(fetch);
    await client.callTool({ name, arguments: args });
    const url = new URL(fetch.mock.calls[0][0]);
    expect(url.pathname).toBe(path);
    const id = (args as Record<string, number>).idManutencao ?? (args as Record<string, number>).idVistoria;
    if (id) expect(url.searchParams.get("id")).toBe(String(id));
  });

  it("detalhar_manutencao filtra pelo ID no conector, porque a API devolve todas", async () => {
    const fetch = mockFetch({
      status: "200",
      session: "abc",
      data: [
        { id_manutencao_man: "9", st_descricao: "Troca de torneira" },
        { id_manutencao_man: "10", st_descricao: "Pintura" },
      ],
    });
    const client = await connect(fetch);
    const r = JSON.parse(text(await client.callTool({ name: "detalhar_manutencao", arguments: { dado: "historico", idManutencao: 9 } })));
    expect(r.session).toBeUndefined();
    expect(r.data.total).toBe(1);
    expect(r.data.itens).toEqual([{ id_manutencao_man: "9", st_descricao: "Troca de torneira" }]);
  });

  it("rejeita a rota de itens de vistoria, que não existe na API", async () => {
    const fetch = mockFetch([]);
    const client = await connect(fetch);
    const r = await client.callTool({ name: "detalhar_vistoria", arguments: { dado: "itens" } });
    expect(r.isError).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejeita um dado fora da lista (nada de rota vinda do modelo)", async () => {
    const fetch = mockFetch([]);
    const client = await connect(fetch);
    const r = await client.callTool({ name: "detalhar_vistoria", arguments: { dado: "../contratos" } });
    expect(r.isError).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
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
