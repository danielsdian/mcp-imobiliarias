// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias

import { readFileSync } from "node:fs";
import { AVISO_FORA_DO_FORMATO, formatResult } from "@mcp-imobiliarias/core/server.js";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { describe, expect, it } from "vitest";
import { mockFetch } from "../../../test-utils/helpers.js";
import { RELATORIO_TOOL_NAMES } from "../src/relatorios.js";
import { createErpServer } from "../src/server.js";
import { SUPERLOGICA_TOOLS as TOOLS, toSuperlogicaDate } from "../src/tools.js";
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
  it("anuncia no handshake a versão do conector, a do package.json", async () => {
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    const client = await connect(mockFetch([]));
    expect(client.getServerVersion()).toMatchObject({
      name: "Superlogica ERP",
      title: "Superlogica ERP",
      version: pkg.version,
    });
    await client.close();
  });

  it("lista todas as ferramentas, todas somente leitura", async () => {
    const client = await connect(mockFetch([]));
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(
      [
        ...TOOLS.map((t) => t.name),
        "consultar_situacao_imovel",
        "consultar_situacao_pessoa",
        ...RELATORIO_TOOL_NAMES,
      ].sort(),
    );
    for (const tool of tools) {
      expect(tool.annotations?.readOnlyHint).toBe(true);
      expect(tool.annotations?.destructiveHint).toBe(false);
    }
  });

  it("lista as ferramentas sem o que só gasta tokens ($schema, limites de inteiro seguro, título repetido)", async () => {
    const { tools } = await (await connect(mockFetch([]))).listTools();
    const json = JSON.stringify(tools);
    expect(json).not.toContain("$schema");
    expect(json).not.toContain(String(Number.MAX_SAFE_INTEGER));
    expect(json).not.toContain('"execution"');
    for (const tool of tools) expect(tool.annotations?.title).toBeUndefined();
    const contratos = tools.find((t) => t.name === "listar_contratos")!;
    expect(contratos.title).toBe("Listar contratos de locação");
    expect((contratos.inputSchema.properties as Record<string, unknown>).id).toEqual({
      type: "integer",
      exclusiveMinimum: 0,
      description: "ID do contrato.",
    });
    // O orçamento da listagem (incluindo outputSchema): falha se alguém engordar as descrições sem perceber.
    // 36.000 -> 38.500 (21/12/2026): outputSchema da paginação local em 3 ferramentas (cerca de 2.100).
    // 38.500 -> 43.000 (21/12/2026): outputSchema em mais 25 listagens (cerca de 4.000, já descontado o que
    // enxugarEsquema passou a tirar) e descrições com paginação, ordem e quando não usar (cerca de 1.200).
    // 43.000 -> 44.500 (22/12/2026): descrições de até 450 caracteres com a sintaxe e a interação dos
    // parâmetros pedidas pelo TDQS, em 10 ferramentas (cerca de 900).
    expect(json.length).toBeLessThan(44_500);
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
      listar_historico_contrato: { id: 1 },
      listar_encargos_imovel: { idImovel: 1 },
      consultar_extrato_caixa: { dataInicio: "01/11/2026", dataFim: "30/11/2026" },
      detalhar_manutencao: { dado: "historico" },
      detalhar_vistoria: { dado: "historico" },
      listar_cidades_bairros: { tipo: "bairros" },
      listar_clientes_por_situacao: { situacao: "adimplentes" },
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
      arguments: {
        status: "pendentes",
        idContrato: 456,
        idCliente: 9,
        dataInicio: "2026-11-01",
        dataFim: "30/11/2026",
      },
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
    expect(((init?.headers ?? {}) as Record<string, string>).app_token).toBe(ERP_CONFIG.appToken);
    expect(text(r)).toContain("1500.00");
  });

  it("listar_inadimplencia sempre manda a página (padrão 1, com 50): sem ela a API devolve tudo", async () => {
    const fetch = mockFetch([]);
    await (await connect(fetch)).callTool({ name: "listar_inadimplencia", arguments: {} });
    const url = new URL(fetch.mock.calls[0][0]);
    expect(url.searchParams.get("pagina")).toBe("1");
    expect(url.searchParams.get("itensPorPagina")).toBe("50");
    const recusa = await (await connect(mockFetch([]))).callTool({
      name: "listar_inadimplencia",
      arguments: { itensPorPagina: 201 },
    });
    expect(recusa.isError).toBe(true);
  });

  it("listar_vistorias com idImovel busca 500, filtra pelo imóvel e pagina no conector", async () => {
    const vistorias = [
      ...Array.from({ length: 25 }, (_, i) => ({ id_vistoria_vis: String(i + 1), id_imovel_vis: "183" })),
      { id_vistoria_vis: "90", id_imovel_vis: "322" },
      { id_vistoria_vis: "91", id_imovel_imo: "183" },
    ];
    const fetch = mockFetch({ status: "200", session: "abc", data: vistorias });
    const r = await (await connect(fetch)).callTool({
      name: "listar_vistorias",
      arguments: { idImovel: 183, tipo: "entrada", pagina: 2 },
    });
    const url = new URL(fetch.mock.calls[0][0]);
    expect(url.searchParams.get("id_imovel_imo")).toBeNull();
    expect(url.searchParams.get("fl_tipo_vis")).toBe("entrada");
    expect(url.searchParams.get("pagina")).toBe("1");
    expect(url.searchParams.get("itensPorPagina")).toBe("500");
    expect(r.isError).toBeFalsy();
    const sc = r.structuredContent as { data: { total: number; totalDePaginas: number; itens: unknown[] } };
    expect(sc.data).toMatchObject({ total: 26, pagina: 2, itensPorPagina: 20, totalDePaginas: 2 });
    expect(sc.data.itens).toHaveLength(6);
    expect(JSON.stringify(sc)).not.toContain('"322"');
  });

  it("listar_vistorias sem idImovel repassa a paginação e devolve a lista da API", async () => {
    const fetch = mockFetch({ status: "200", data: [{ id_vistoria_vis: "1", id_imovel_vis: "183" }] });
    const r = await (await connect(fetch)).callTool({ name: "listar_vistorias", arguments: { itensPorPagina: 5 } });
    const url = new URL(fetch.mock.calls[0][0]);
    expect(url.searchParams.get("itensPorPagina")).toBe("5");
    expect(url.searchParams.get("pagina")).toBeNull();
    expect(r.structuredContent).toEqual({ status: "200", data: [{ id_vistoria_vis: "1", id_imovel_vis: "183" }] });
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

describe("financeiro ampliado", () => {
  const CPF = "52998224725";

  it("listar_cobrancas_financeiro traduz filtros, recorta colunas e nunca devolve token, cartão ou Pix", async () => {
    const cobranca = {
      id_recebimento_recb: 101,
      id_sacado_sac: 7,
      st_nome_sac: "Fulano",
      st_cgc_sac: CPF,
      st_email_sac: "fulano@exemplo.com.br",
      vl_emitido_recb: "1500.00",
      fl_status_recb: 0,
      link_2via: "https://exemplo.test/2via",
      st_tokendaconta_recb: "tok-123",
      st_numerocartao_recb: "4111111111111111",
      st_pixqrcode_recb: "00020126pix",
      publickey: "pk-1",
      st_observacaoexterna_recb: "texto longo",
    };
    const fetch = mockFetch([cobranca]);
    const client = await connect(fetch);
    const r = await client.callTool({
      name: "listar_cobrancas_financeiro",
      arguments: {
        status: "liquidadas",
        dataInicio: "01/11/2026",
        dataFim: "30/11/2026",
        porDataDeCredito: true,
        clientes: [7, 8],
        idConta: 3,
        itensPorPagina: 20,
      },
    });
    const url = new URL(fetch.mock.calls[0][0]);
    expect(url.origin + url.pathname).toBe("https://api.exemplo.test/v2/financeiro/cobranca");
    expect(url.searchParams.get("status")).toBe("liquidadas");
    expect(url.searchParams.get("dtInicio")).toBe("11/01/2026");
    expect(url.searchParams.get("filtrarpor")).toBe("credito");
    expect(url.searchParams.get("CLIENTES")).toBe("7,8");
    expect(url.searchParams.get("idConta")).toBe("3");
    expect(url.searchParams.get("itensPorPagina")).toBe("20");
    const [item] = JSON.parse(text(r));
    expect(item).toMatchObject({ id_recebimento_recb: 101, st_nome_sac: "Fulano", st_cgc_sac: "***.982.247-**" });
    expect(item).not.toHaveProperty("st_observacaoexterna_recb");
    expect(item).not.toHaveProperty("st_email_sac");

    const completo = await client.callTool({ name: "listar_cobrancas_financeiro", arguments: { completo: true } });
    const body = text(completo);
    expect(body).toContain("st_observacaoexterna_recb");
    for (const segredo of ["tok-123", "4111111111111111", "00020126pix", "pk-1", "tokendaconta", "publickey"]) {
      expect(body).not.toContain(segredo);
    }
    expect(body).not.toContain(CPF);
  });

  it("envia sempre a página 1 por padrão, porque sem ela a API devolve tudo", async () => {
    const fetch = mockFetch([]);
    const client = await connect(fetch);
    for (const name of [
      "listar_fornecedores",
      "listar_clientes_financeiro",
      "listar_clientes_por_situacao",
      "listar_receitas_avulsas",
      "listar_cobrancas_financeiro",
    ]) {
      await client.callTool({
        name,
        arguments: name === "listar_clientes_por_situacao" ? { situacao: "adimplentes" } : {},
      });
    }
    for (const [u] of fetch.mock.calls) {
      const url = new URL(u);
      expect(url.searchParams.get("pagina"), url.pathname).toBe("1");
      expect(url.searchParams.get("itensPorPagina"), url.pathname).toBe("50");
    }
  });

  it("rejeita data em MM/DD antes de chamar a API", async () => {
    const fetch = mockFetch([]);
    const client = await connect(fetch);
    const r = await client.callTool({ name: "listar_contas_a_pagar", arguments: { dataInicio: "11/30/2026" } });
    expect(r.isError).toBe(true);
    expect(JSON.stringify(r.content)).toContain("dia antes do mês");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejeita status que a API não aceita", async () => {
    const fetch = mockFetch([]);
    const client = await connect(fetch);
    const r = await client.callTool({ name: "listar_cobrancas_financeiro", arguments: { status: "creditadas" } });
    expect(r.isError).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("listar_contas_a_pagar usa /despesas do financeiro, pagina na API e mascara dados bancários", async () => {
    const fetch = mockFetch([
      {
        id_contabanco_mov: 5,
        fornecedor_formatado: "Elétrica X",
        vl_valor_mov: "320.00",
        st_conta_mov: "123456-7",
        st_agenciabanco_mov: "0001",
        st_obs: "x",
      },
    ]);
    const client = await connect(fetch);
    const r = await client.callTool({
      name: "listar_contas_a_pagar",
      arguments: {
        status: "pendentes",
        dataInicio: "2026-12-01",
        dataFim: "2026-12-31",
        pagina: 2,
        itensPorPagina: 50,
      },
    });
    const url = new URL(fetch.mock.calls[0][0]);
    expect(url.origin + url.pathname).toBe("https://api.exemplo.test/v2/financeiro/despesas");
    expect(url.searchParams.get("dtFim")).toBe("12/31/2026");
    expect(url.searchParams.get("pagina")).toBe("2");
    // A API ignora "status": o filtro é flstatus (2 = pendentes).
    expect(url.searchParams.get("flstatus")).toBe("2");
    expect(url.searchParams.has("status")).toBe(false);
    expect(JSON.parse(text(r))[0]).toEqual({
      id_contabanco_mov: 5,
      fornecedor_formatado: "Elétrica X",
      vl_valor_mov: "320.00",
    });

    const completo = text(await client.callTool({ name: "listar_contas_a_pagar", arguments: { completo: true } }));
    // Sem página, a API devolve o período inteiro: a primeira página vai sempre.
    const padrao = new URL(fetch.mock.calls[1][0]);
    expect(padrao.searchParams.get("pagina")).toBe("1");
    expect(padrao.searchParams.get("itensPorPagina")).toBe("50");
    expect(padrao.searchParams.has("flstatus")).toBe(false);
    expect(completo).not.toContain("123456-7");
    expect(completo).not.toContain("0001");
  });

  it("listar_plano_de_contas e listar_centros_custo passam o id", async () => {
    const fetch = mockFetch([{ st_conta_cont: "1.1.1", st_descricao_cont: "Aluguéis" }]);
    const client = await connect(fetch);
    await client.callTool({ name: "listar_plano_de_contas", arguments: { id: 2 } });
    await client.callTool({ name: "listar_centros_custo", arguments: { pesquisa: "adm" } });
    const plano = new URL(fetch.mock.calls[0][0]);
    expect(plano.pathname).toBe("/v2/financeiro/planocontas");
    expect(plano.searchParams.get("id")).toBe("2");
    const cc = new URL(fetch.mock.calls[1][0]);
    expect(cc.pathname).toBe("/v2/financeiro/centrocustos");
    expect(cc.searchParams.get("pesquisa")).toBe("adm");
  });

  it("listar_fornecedores mascara CNPJ, RG, conta, agência e Pix", async () => {
    const fornecedor = {
      id_favorecido_fav: 9,
      st_nome_fav: "Elétrica X",
      st_cnpj_fav: "11.222.333/0001-81",
      st_rg_fav: "12.345.678-9",
      st_conta_fav: "998877-1",
      st_agenciabanco_fav: "4321",
      favorecido_pix: "chave@exemplo.com.br",
      st_telefone_fav: "(11) 4000-0000",
    };
    const fetch = mockFetch([fornecedor]);
    const client = await connect(fetch);
    const principal = JSON.parse(
      text(await client.callTool({ name: "listar_fornecedores", arguments: { pesquisa: "eletrica" } })),
    );
    expect(principal[0]).toMatchObject({
      id_favorecido_fav: 9,
      st_cnpj_fav: "**.***.333/0001-**",
      st_telefone_fav: "(11) 4000-0000",
    });
    expect(principal[0]).not.toHaveProperty("st_conta_fav");
    const completo = text(await client.callTool({ name: "listar_fornecedores", arguments: { completo: true } }));
    for (const valor of ["11.222.333/0001-81", "12.345.678-9", "998877-1", "4321", "chave@exemplo.com.br"]) {
      expect(completo).not.toContain(valor);
    }
  });

  it("listar_clientes_financeiro mascara CPF e RG e mantém telefone e e-mail", async () => {
    const fetch = mockFetch({
      status: 200,
      data: [
        {
          id_sacado_sac: 7,
          st_nome_sac: "Fulano",
          st_cgc_sac: CPF,
          st_rg_sac: "12.345.678-9",
          st_telefone_sac: "(11) 98888-7777",
          st_email_sac: "f@exemplo.com.br",
        },
      ],
    });
    const client = await connect(fetch);
    const r = await client.callTool({ name: "listar_clientes_financeiro", arguments: { id: 7 } });
    expect(new URL(fetch.mock.calls[0][0]).searchParams.get("id")).toBe("7");
    const body = JSON.parse(text(r));
    expect(body.data[0]).toEqual({
      id_sacado_sac: 7,
      st_nome_sac: "Fulano",
      st_cgc_sac: "***.982.247-**",
      st_telefone_sac: "(11) 98888-7777",
      st_email_sac: "f@exemplo.com.br",
    });
  });

  it("listar_clientes_por_situacao (inadimplentes) recorta cliente e cobranças em aberto e converte posicaoEm", async () => {
    const fetch = mockFetch([
      {
        id_sacado_sac: 7,
        st_nome_sac: "Fulano",
        st_cgc_sac: CPF,
        st_obs_sac: "x",
        recebimento: [
          { id_recebimento_recb: 1, vl_total_recb: "900.00", st_tokendaconta_recb: "tok", st_instrucoes_recb: "y" },
        ],
      },
    ]);
    const client = await connect(fetch);
    const r = await client.callTool({
      name: "listar_clientes_por_situacao",
      arguments: { situacao: "inadimplentes", posicaoEm: "13/12/2026", clientes: [7] },
    });
    const url = new URL(fetch.mock.calls[0][0]);
    expect(url.pathname).toBe("/v2/financeiro/clientes/inadimplencia");
    expect(url.searchParams.get("posicaoEm")).toBe("12/13/2026");
    expect(url.searchParams.getAll("CLIENTES[]")).toEqual(["7"]);
    expect(JSON.parse(text(r))).toEqual([
      {
        id_sacado_sac: 7,
        st_nome_sac: "Fulano",
        st_cgc_sac: "***.982.247-**",
        recebimento: [{ id_recebimento_recb: 1, vl_total_recb: "900.00" }],
      },
    ]);
  });

  it("listar_clientes_por_situacao (adimplentes) usa ids separados por vírgula", async () => {
    const fetch = mockFetch([]);
    const client = await connect(fetch);
    await client.callTool({
      name: "listar_clientes_por_situacao",
      arguments: { situacao: "adimplentes", clientes: [1, 2] },
    });
    const url = new URL(fetch.mock.calls[0][0]);
    expect(url.pathname).toBe("/v2/financeiro/clientes/adimplentes");
    expect(url.searchParams.get("ids")).toBe("1,2");
  });

  it("listar_receitas_avulsas filtra as que estão fora de cobrança", async () => {
    const fetch = mockFetch([]);
    const client = await connect(fetch);
    await client.callTool({
      name: "listar_receitas_avulsas",
      arguments: { apenasForaDeCobranca: true, clientes: [3] },
    });
    const url = new URL(fetch.mock.calls[0][0]);
    expect(url.pathname).toBe("/v2/financeiro/composicao");
    expect(url.searchParams.get("apenasNaoPertecentesACobrancas")).toBe("1");
    expect(url.searchParams.getAll("CLIENTES[]")).toEqual(["3"]);
  });

  it("listar_notas_fiscais nunca devolve o XML da nota", async () => {
    const fetch = mockFetch([
      { id_nota_not: 4, st_numero_not: "123", tx_nfsexml_not: "<xml>enorme</xml>", st_outro_not: "z" },
    ]);
    const client = await connect(fetch);
    const principal = JSON.parse(
      text(await client.callTool({ name: "listar_notas_fiscais", arguments: { dataInicio: "01/12/2026" } })),
    );
    expect(principal).toEqual([{ id_nota_not: 4, st_numero_not: "123" }]);
    const completo = text(await client.callTool({ name: "listar_notas_fiscais", arguments: { completo: true } }));
    expect(completo).toContain("st_outro_not");
    expect(completo).not.toContain("enorme");
  });

  it("listar_notas_fiscais troca emitidas e canceladas pelo número que a API espera", async () => {
    const fetch = mockFetch([]);
    const client = await connect(fetch);
    for (const [status, enviado] of [
      ["emitidas", "0"],
      ["canceladas", "-1"],
      ["pendentes", "pendentes"],
    ]) {
      await client.callTool({ name: "listar_notas_fiscais", arguments: { status } });
      expect(new URL(fetch.mock.calls.at(-1)![0]).searchParams.get("status")).toBe(enviado);
    }
    const sem = await client.callTool({ name: "listar_notas_fiscais", arguments: {} });
    expect(sem.isError).toBeFalsy();
    expect(new URL(fetch.mock.calls.at(-1)![0]).searchParams.has("status")).toBe(false);
  });

  it("consultar_saldo_caixa devolve a linha de saldo em itens", async () => {
    const fetch = mockFetch([{ id_conta_cb: "0", saldo: "1531.8", dt_ordenacao: "07/01/2019" }]);
    const client = await connect(fetch);
    const r = await client.callTool({ name: "consultar_saldo_caixa", arguments: { idConta: 2 } });
    expect(new URL(fetch.mock.calls[0][0]).searchParams.get("idConta")).toBe("2");
    expect(r.structuredContent).toEqual({ itens: [{ id_conta_cb: "0", saldo: "1531.8", dt_ordenacao: "07/01/2019" }] });
  });

  it("listar_formas_pagamento consulta a tabela auxiliar", async () => {
    const fetch = mockFetch([{ id_forma_pag: 1, st_forma_pag: "Boleto" }]);
    const client = await connect(fetch);
    const r = await client.callTool({ name: "listar_formas_pagamento", arguments: {} });
    expect(new URL(fetch.mock.calls[0][0]).pathname).toBe("/v2/financeiro/formasdepagamento");
    expect(text(r)).toContain("Boleto");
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
    [undefined, "/imobiliaria/api/pessoas"],
    ["todos", "/imobiliaria/api/pessoas"],
    ["proprietarios", "/imobiliaria/api/proprietarios"],
    ["inquilinos", "/imobiliaria/api/locatarios"],
    ["fiadores", "/imobiliaria/api/fiadores"],
    ["corretores", "/imobiliaria/api/corretores"],
  ])("listar_pessoas papel=%s chama %s com busca e paginação e mascara documentos e banco", async (papel, path) => {
    const fetch = mockFetch([PESSOA]);
    const client = await connect(fetch);
    const r = await client.callTool({
      name: "listar_pessoas",
      arguments: { papel, pesquisa: "Maria", pagina: 2, itensPorPagina: 20 },
    });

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
    const resumo = JSON.parse(
      text(await (await connect(mockFetch([extra]))).callTool({ name: "listar_pessoas", arguments: {} })),
    );
    expect(Object.keys(resumo[0]).sort()).toEqual(
      ["id_pessoa_pes", "st_nome_pes", "st_cnpj_pes", "st_email_pes", "st_celular_pes", "st_cidade_pes"].sort(),
    );
    expect(resumo[0].st_cnpj_pes).toBe("***.982.247-**");

    const completo = JSON.parse(
      text(
        await (await connect(mockFetch([extra]))).callTool({ name: "listar_pessoas", arguments: { completo: true } }),
      ),
    );
    expect(completo[0].st_profissao_pes).toBe("Vendedora");
    expect(completo[0].st_rg_pes).not.toBe("12.345.678-9");
  });

  it("aplica as colunas principais também no formato embrulhado da API real ({ status, data })", async () => {
    const fetch = mockFetch({
      status: "200",
      session: "abc",
      data: [{ ...PESSOA, st_profissao_pes: "Vendedora", contratos: [{ id: 1 }] }],
    });
    const r = JSON.parse(
      text(await (await connect(fetch)).callTool({ name: "listar_pessoas", arguments: { papel: "proprietarios" } })),
    );
    expect(r.status).toBe("200");
    expect(r.session).toBeUndefined();
    expect(r.data[0].st_nome_pes).toBe("Maria Exemplo");
    expect(r.data[0].st_profissao_pes).toBeUndefined();
    expect(r.data[0].contratos).toBeUndefined();
  });

  it("busca uma pessoa pelo ID e rejeita pesquisa vazia", async () => {
    const fetch = mockFetch([PESSOA]);
    const client = await connect(fetch);
    await client.callTool({ name: "listar_pessoas", arguments: { papel: "proprietarios", id: 35 } });
    expect(new URL(fetch.mock.calls[0][0]).searchParams.get("id")).toBe("35");

    const bad = await client.callTool({ name: "listar_pessoas", arguments: { papel: "inquilinos", pesquisa: "" } });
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
    const r = JSON.parse(
      text(await client.callTool({ name: "listar_manutencoes", arguments: { idImovel: 183, completo: true } })),
    );
    expect(r.data.total).toBe(1);
    expect(r.data.itens[0].id_manutencao_man).toBe("2");
    expect(r.data.itens[0].st_cartorio_imo).toBe("Cartório Exemplo");
  });
});

describe("saída estruturada das ferramentas com paginação local", () => {
  it("anuncia outputSchema tolerante em todas as listagens", async () => {
    const { tools } = await (await connect(mockFetch([]))).listTools();
    const comSaida = tools.filter((t) => t.outputSchema && TOOLS.some((s) => s.name === t.name)).map((t) => t.name);
    expect(comSaida.sort()).toEqual(TOOLS.map((t) => t.name).sort());
    // O cliente MCP valida o structuredContent: additionalProperties false recusaria qualquer chave a mais.
    for (const t of tools) expect(JSON.stringify(t.outputSchema ?? {}), t.name).not.toContain("additionalProperties");
  });

  // Argumentos obrigatórios das ferramentas que têm algum.
  const OBRIGATORIOS: Record<string, Record<string, unknown>> = {
    listar_historico_contrato: { id: 1 },
    listar_encargos_imovel: { idImovel: 1 },
    consultar_extrato_caixa: { dataInicio: "01/11/2026", dataFim: "30/11/2026" },
    detalhar_manutencao: { dado: "historico" },
    detalhar_vistoria: { dado: "historico" },
    listar_cidades_bairros: { tipo: "bairros" },
    listar_clientes_por_situacao: { situacao: "inadimplentes" },
  };
  const COM_SAIDA = TOOLS.filter((t) => t.outputShape);

  it.each([
    ["lista embrulhada da API Imobiliárias", { status: "200", session: "abc", data: [{ id: 1, nome: "x" }] }],
    ["lista direta da API Financeiro", [{ id: 1 }, { id: 2 }]],
    ["lista vazia", { status: "200", data: [] }],
    ["um registro solto", { id_sacado_sac: "7", st_nome_sac: "Fulano" }],
    ["erro no corpo da resposta", { status: "500", msg: "Erro na consulta" }],
    ["corpo vazio", ""],
  ])("structuredContent válido com %s em todas as ferramentas com outputSchema", async (_caso, corpo) => {
    const client = await connect(mockFetch(corpo));
    for (const tool of COM_SAIDA) {
      const r = await client.callTool({ name: tool.name, arguments: OBRIGATORIOS[tool.name] ?? {} });
      expect(r.isError, `${tool.name}: ${text(r)}`).toBeFalsy();
      expect(r.structuredContent, tool.name).toBeTypeOf("object");
    }
  });

  it("resposta fora do formato vira só um aviso no structuredContent, com o texto inteiro", async () => {
    const client = await connect(mockFetch({ status: "200", data: { inesperado: true } }));
    const r = await client.callTool({ name: "listar_imoveis", arguments: {} });
    expect(r.isError).toBeFalsy();
    expect(r.structuredContent).toEqual({ aviso: AVISO_FORA_DO_FORMATO });
    expect(text(r)).toContain("inesperado");
  });

  it("listar_cidades_bairros aceita lista de nomes", async () => {
    const r = await (await connect(mockFetch({ status: "200", data: ["Centro", "Jardim"] }))).callTool({
      name: "listar_cidades_bairros",
      arguments: { tipo: "bairros" },
    });
    expect(r.structuredContent).toEqual({ status: "200", data: ["Centro", "Jardim"] });
  });

  it("structuredContent é cortado como o texto, em registros inteiros e com aviso", async () => {
    const pessoas = Array.from({ length: 300 }, (_, i) => ({ id_pessoa_pes: i, st_nome_pes: "n".repeat(40) }));
    const client = await connect(mockFetch({ status: "200", data: pessoas }), {
      ...ERP_CONFIG,
      maxResponseChars: 2_000,
    });
    const r = await client.callTool({ name: "listar_pessoas", arguments: {} });
    const sc = r.structuredContent as { data: unknown[]; aviso: string };
    expect(sc.data.length).toBeGreaterThan(0);
    expect(sc.data.length).toBeLessThan(300);
    expect(sc.aviso).toContain(`${sc.data.length} de 300 registros`);
    expect(JSON.stringify(sc.data).length).toBeLessThanOrEqual(2_000);
  });

  it("devolve structuredContent na lista embrulhada da API Imobiliárias, inclusive vazia", async () => {
    const cheia = await (
      await connect(mockFetch({ status: "200", data: [{ id_manutencao_man: "7", fl_situacao_man: "1" }] }))
    ).callTool({ name: "detalhar_manutencao", arguments: { dado: "historico", idManutencao: 7 } });
    expect(cheia.isError).toBeFalsy();
    expect(cheia.structuredContent).toMatchObject({ data: { total: 1, pagina: 1, itensPorPagina: 50 } });

    const vazia = await (await connect(mockFetch({ status: "200", data: [] }))).callTool({
      name: "listar_manutencoes",
      arguments: {},
    });
    expect(vazia.isError).toBeFalsy();
    expect(vazia.structuredContent).toMatchObject({ data: { total: 0, totalDePaginas: 1 } });
  });

  it("devolve structuredContent na lista direta da API Financeiro e aceita resposta fora do formato", async () => {
    const extrato = await (await connect(mockFetch([{ id_mov: 1 }, { id_mov: 2 }]))).callTool({
      name: "consultar_extrato_caixa",
      arguments: { dataInicio: "01/11/2026", dataFim: "30/11/2026", itensPorPagina: 1 },
    });
    expect(extrato.structuredContent).toMatchObject({ total: 2, totalDePaginas: 2, itens: [{ id_mov: 1 }] });

    const estranha = await (await connect(mockFetch({ status: 200, msg: "sem dados" }))).callTool({
      name: "listar_manutencoes",
      arguments: {},
    });
    expect(estranha.isError).toBeFalsy();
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
    ["listar_despesas_imoveis_vagos", { idImovel: 183, detalhado: true }, "/imobiliaria/api/imoveisdespesa/listar"],
    ["listar_cidades_bairros", { tipo: "cidades" }, "/imobiliaria/api/imoveis/cidades"],
    ["listar_cidades_bairros", { tipo: "bairros" }, "/imobiliaria/api/imoveis/bairros"],
  ])("%s %j chama %s", async (name, args, path) => {
    const fetch = mockFetch([]);
    const client = await connect(fetch);
    await client.callTool({ name, arguments: args });
    const url = new URL(fetch.mock.calls[0][0]);
    expect(url.pathname).toBe(path);
    const id =
      (args as Record<string, unknown> as Record<string, number>).idManutencao ??
      (args as Record<string, unknown> as Record<string, number>).idVistoria;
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
    const r = JSON.parse(
      text(await client.callTool({ name: "detalhar_manutencao", arguments: { dado: "historico", idManutencao: 9 } })),
    );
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
  it("trunca listas grandes em registros inteiros, com aviso", () => {
    const data = Array.from({ length: 500 }, (_, i) => ({ id: i, descricao: "x".repeat(50) }));
    const out = formatResult(data, { maskSensitive: true, maxResponseChars: 1_000 });
    const [json, aviso] = out.split("\n");
    expect(json.length).toBeLessThanOrEqual(1_000);
    const itens = JSON.parse(json);
    expect(itens[0]).toEqual({ id: 0, descricao: "x".repeat(50) });
    expect(aviso).toContain(`${itens.length} de 500 registros`);
  });

  it("corta em registros também no formato embrulhado ({ data }) e na paginação local ({ itens })", () => {
    for (const campo of ["data", "itens"]) {
      const data = { total: 300, [campo]: Array.from({ length: 300 }, (_, i) => ({ id: i, d: "y".repeat(40) })) };
      const [json, aviso] = formatResult(data, { maskSensitive: true, maxResponseChars: 2_000 }).split("\n");
      const r = JSON.parse(json);
      expect(r.total).toBe(300);
      expect(aviso).toContain(`${r[campo].length} de 300 registros`);
    }
  });

  it("sem lista, corta o texto com aviso", () => {
    const out = formatResult({ texto: "z".repeat(5_000) }, { maskSensitive: true, maxResponseChars: 1_000 });
    expect(out.length).toBeLessThan(1_200);
    expect(out).toContain("Resposta truncada");
  });
});
