// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { describe, expect, it, vi } from "vitest";
import {
  apropriacoesDe,
  calcularFluxoCaixa,
  chavePeriodo,
  codigoNoNivel,
  contasDoPlano,
  diaDaApi,
  diaDaEntrada,
  fatiasMensais,
  montarDre,
  valorNumerico,
} from "../src/relatorios.js";
import { createErpServer } from "../src/server.js";
import { ERP_CONFIG } from "./fixtures.js";

/** fetch simulado: a função recebe a URL e devolve o corpo JSON. */
function fetchPor(responder: (url: URL) => unknown) {
  return vi.fn(async (input: string, _init?: RequestInit) => {
    const url = new URL(input);
    return new Response(JSON.stringify(responder(url)), { status: 200 });
  });
}

async function chamar(fetch: ReturnType<typeof fetchPor>, name: string, args: Record<string, unknown>) {
  const server = createErpServer(ERP_CONFIG, fetch);
  const client = new Client({ name: "teste", version: "0.0.0" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  const result = await client.callTool({ name, arguments: args });
  const text = (result.content as Array<{ type: string; text: string }>)[0].text;
  return { result, text, json: result.isError ? undefined : JSON.parse(text) };
}

/** Lançamento do caixa no formato da API (valores e datas como texto, datas em MM/DD/AAAA). */
function mov(id: number, valor: string, liquidacao: string, extra: Record<string, unknown> = {}) {
  return {
    id_contabanco_mov: String(id),
    id_conta_cb: "1",
    st_descricao_cb: "Conta corrente",
    vl_valor_mov: valor,
    fl_status_mov: "1",
    fl_transferencia_trans: "0",
    dt_liquidacao_mov: liquidacao,
    dt_vencimento_mov: liquidacao,
    st_historico_mov: "Lançamento de teste",
    ...extra,
  };
}

const SALDO_ANTERIOR = {
  id_contabanco_mov: "0",
  id_conta_cb: "0",
  fl_status_mov: "-1",
  saldo: "1000.00",
  st_historico_mov: "Saldo anterior",
  dt_ordenacao: "10/31/2026",
};

const PLANO = [
  { st_conta_cont: "1", st_descricao_cont: "Receitas" },
  { st_conta_cont: "1.1", st_descricao_cont: "Taxas de administração" },
  { st_conta_cont: "1.1.1", st_descricao_cont: "Taxa de administração de locação" },
  { st_conta_cont: "2", st_descricao_cont: "Despesas" },
  { st_conta_cont: "2.1", st_descricao_cont: "Despesas administrativas" },
  { st_conta_cont: "2.1.4", st_descricao_cont: "Aluguel do escritório" },
];

describe("datas e valores", () => {
  it("converte as datas de entrada e as da API", () => {
    expect(diaDaEntrada("05/11/2026")).toBe("2026-11-05");
    expect(diaDaEntrada("2026-11-05")).toBe("2026-11-05");
    expect(() => diaDaEntrada("31/02/2026")).toThrow(/inválida/);
    // A API devolve MM/DD/AAAA, às vezes com hora.
    expect(diaDaApi("11/03/2026")).toBe("2026-11-03");
    expect(diaDaApi("10/19/2026 17:08:16")).toBe("2026-10-19");
    expect(diaDaApi("")).toBeUndefined();
  });

  it("lê valores em texto, inclusive no formato brasileiro", () => {
    expect(valorNumerico("-1983.43")).toBe(-1983.43);
    expect(valorNumerico("1.234,56")).toBe(1234.56);
    expect(valorNumerico(undefined)).toBe(0);
    expect(valorNumerico("abc")).toBe(0);
  });

  it("divide o período em meses do calendário", () => {
    expect(fatiasMensais("2026-10-15", "2026-12-10")).toEqual([
      ["2026-10-15", "2026-10-31"],
      ["2026-11-01", "2026-11-30"],
      ["2026-12-01", "2026-12-10"],
    ]);
  });

  it("agrupa por mês, semana (segunda-feira) e dia", () => {
    expect(chavePeriodo("2026-11-05", "mes")).toBe("2026-11");
    expect(chavePeriodo("2026-11-05", "semana")).toBe("2026-11-02"); // quinta → segunda
    expect(chavePeriodo("2026-11-08", "semana")).toBe("2026-11-02"); // domingo → segunda anterior
    expect(chavePeriodo("2026-11-05", "dia")).toBe("2026-11-05");
  });
});

describe("calcularFluxoCaixa", () => {
  const lancamentos = [
    SALDO_ANTERIOR,
    mov(1, "500.00", "11/03/2026"),
    mov(2, "-200.00", "11/10/2026"),
    mov(3, "-50.00", "12/01/2026", { id_conta_cb: "2", st_descricao_cb: "Caixa interno" }),
    mov(4, "-300.00", "12/02/2026", { fl_transferencia_trans: "1" }),
    mov(5, "300.00", "12/02/2026", { fl_transferencia_trans: "1", id_conta_cb: "2", st_descricao_cb: "Caixa interno" }),
    mov(6, "999.00", "", { fl_status_mov: "0", dt_vencimento_mov: "12/20/2026" }),
    mov(7, "10.00", "01/05/2027"),
  ];

  it("soma entradas, saídas e transferências por mês, com saldo corrente", () => {
    const fluxo = calcularFluxoCaixa(lancamentos, {
      inicio: "2026-11-01",
      fim: "2026-12-31",
      agrupamento: "mes",
      saldoInicial: 1000,
    });
    expect(fluxo.periodos).toEqual([
      {
        periodo: "2026-11",
        entradas: 500,
        saidas: 200,
        transferencias: 0,
        liquido: 300,
        lancamentos: 2,
        saldoFinal: 1300,
      },
      {
        periodo: "2026-12",
        entradas: 0,
        saidas: 50,
        transferencias: 0,
        liquido: -50,
        lancamentos: 3,
        saldoFinal: 1250,
      },
    ]);
    expect(fluxo.totais).toMatchObject({ entradas: 500, saidas: 250, liquido: 250, saldoFinal: 1250 });
    // Transferências se anulam no consolidado, mas aparecem em cada conta.
    expect(fluxo.porConta).toEqual([
      {
        idConta: "1",
        conta: "Conta corrente",
        entradas: 500,
        saidas: 200,
        transferencias: -300,
        liquido: 0,
        lancamentos: 3,
      },
      {
        idConta: "2",
        conta: "Caixa interno",
        entradas: 0,
        saidas: 50,
        transferencias: 300,
        liquido: 250,
        lancamentos: 2,
      },
    ]);
    // Não liquidado fica à parte; fora do período é contado e ignorado.
    expect(fluxo.naoLiquidados).toMatchObject({ entradas: 999, lancamentos: 1 });
    expect(fluxo.ignoradosForaDoPeriodo).toBe(1);
  });

  it("omite saldos quando a API não traz o saldo anterior", () => {
    const fluxo = calcularFluxoCaixa([mov(1, "10.00", "11/03/2026")], {
      inicio: "2026-11-01",
      fim: "2026-11-30",
      agrupamento: "semana",
    });
    expect(fluxo.periodos).toEqual([
      { periodo: "2026-11-02", entradas: 10, saidas: 0, transferencias: 0, liquido: 10, lancamentos: 1 },
    ]);
    expect(fluxo).not.toHaveProperty("saldoInicial");
    expect(fluxo.totais).not.toHaveProperty("saldoFinal");
  });
});

describe("apropriacoesDe", () => {
  it("lê apropriações aninhadas e usa o sinal do lançamento", () => {
    const item = {
      vl_valor_mov: "-150.00",
      apropriacoes: [
        { st_conta_cont: "2.1.4", st_descricao_cont: "Aluguel do escritório", vl_valor_mova: "100.00" },
        { st_conta_cont: "2.1.5", vl_valor_mova: "50.00" },
      ],
    };
    expect(apropriacoesDe(item, -150)).toEqual([
      { codigo: "2.1.4", descricao: "Aluguel do escritório", valor: -100 },
      { codigo: "2.1.5", descricao: undefined, valor: -50 },
    ]);
  });

  it("aceita apropriações num objeto indexado e deixa a diferença sem categoria", () => {
    const item = { apropriacao: { "0": { st_conta_cont: "1.1.1", vl_valor: "80.00" } } };
    expect(apropriacoesDe(item, 100)).toEqual([{ codigo: "1.1.1", descricao: undefined, valor: 80 }, { valor: 20 }]);
  });

  it("usa st_conta_cont do próprio lançamento ou deixa sem categoria", () => {
    expect(apropriacoesDe({ st_conta_cont: "1.1.1" }, 10)).toEqual([
      { codigo: "1.1.1", descricao: undefined, valor: 10 },
    ]);
    expect(apropriacoesDe({ st_historico_mov: "x" }, -10)).toEqual([{ valor: -10 }]);
  });
});

describe("montarDre", () => {
  const plano = contasDoPlano(PLANO);

  it("agrupa por nível do plano e separa receitas e despesas", () => {
    const dre = montarDre(
      [
        { valor: 300, apropriacoes: [{ codigo: "1.1.1", valor: 300 }] },
        { valor: 200, apropriacoes: [{ codigo: "1.1.1", valor: 200 }] },
        { valor: -120, apropriacoes: [{ codigo: "2.1.4", valor: -120 }] },
        { valor: 40, apropriacoes: [{ valor: 40 }] },
        { valor: -30, apropriacoes: [{ valor: -30 }] },
      ],
      plano,
      2,
    );
    expect(dre.receitas).toEqual({
      total: 540,
      contas: [
        { codigo: "1.1", descricao: "Taxas de administração", valor: 500, lancamentos: 2 },
        { descricao: "Sem categoria", valor: 40, lancamentos: 1 },
      ],
    });
    expect(dre.despesas).toEqual({
      total: 150,
      contas: [
        { codigo: "2.1", descricao: "Despesas administrativas", valor: 120, lancamentos: 1 },
        { descricao: "Sem categoria", valor: 30, lancamentos: 1 },
      ],
    });
    expect(dre.resultado).toBe(390);
    expect(dre.margem).toBe("72.2%");
    expect(dre.contagem).toEqual({ lancamentos: 5, comCategoria: 3, semCategoria: 2 });
  });

  it("corta o código no nível pedido", () => {
    expect(codigoNoNivel("2.1.4", 1)).toBe("2");
    expect(codigoNoNivel("2.1.4", 5)).toBe("2.1.4");
  });
});

describe("ferramentas pelo servidor MCP", () => {
  it("calcular_fluxo_caixa busca o caixa mês a mês, em MM/DD/AAAA, e usa o saldo anterior da primeira fatia", async () => {
    const fetch = fetchPor((url) => {
      expect(url.pathname).toBe("/v2/financeiro/caixa");
      const inicio = url.searchParams.get("dtInicio");
      if (inicio === "10/15/2026") return [SALDO_ANTERIOR, mov(1, "100.00", "10/20/2026")];
      return [{ ...SALDO_ANTERIOR, saldo: "9999.00" }, mov(2, "-40.00", "11/05/2026")];
    });
    const { json } = await chamar(fetch, "calcular_fluxo_caixa", {
      dataInicio: "15/10/2026",
      dataFim: "2026-11-30",
      idConta: 1,
    });

    const urls = fetch.mock.calls.map(([u]) => new URL(u));
    expect(urls.map((u) => [u.searchParams.get("dtInicio"), u.searchParams.get("dtFim")])).toEqual([
      ["10/15/2026", "10/31/2026"],
      ["11/01/2026", "11/30/2026"],
    ]);
    expect(urls[0].searchParams.get("idConta")).toBe("1");
    expect(urls[0].searchParams.get("flcreditodebito")).toBe("0");
    expect(json.saldoInicial).toBe(1000);
    expect(json.periodos.map((p: { periodo: string; saldoFinal: number }) => [p.periodo, p.saldoFinal])).toEqual([
      ["2026-10", 1100],
      ["2026-11", 1060],
    ]);
    expect(json.chamadasAPI).toBe(2);
  });

  it("calcular_fluxo_caixa rejeita período invertido, longo demais ou por dia acima de 93 dias", async () => {
    const fetch = fetchPor(() => []);
    expect(
      (await chamar(fetch, "calcular_fluxo_caixa", { dataInicio: "2026-12-01", dataFim: "2026-11-01" })).result.isError,
    ).toBe(true);
    expect(
      (await chamar(fetch, "calcular_fluxo_caixa", { dataInicio: "2025-01-01", dataFim: "2026-06-30" })).result.isError,
    ).toBe(true);
    const porDia = await chamar(fetch, "calcular_fluxo_caixa", {
      dataInicio: "2026-01-01",
      dataFim: "2026-06-30",
      agruparPor: "dia",
    });
    expect(porDia.result.isError).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("calcular_dre no regime de caixa: apropriações, plano escolhido, transferências e diagnóstico", async () => {
    const fetch = fetchPor((url) => {
      if (url.pathname.endsWith("/planocontas")) {
        const id = url.searchParams.get("id");
        if (!id)
          return [
            { id_planoconta_plc: "1", st_nome_plc: "Plano modelo" },
            { id_planoconta_plc: "2", st_nome_plc: "Plano da imobiliária" },
          ];
        return id === "2" ? PLANO : [{ st_conta_cont: "9.9", st_descricao_cont: "Outra" }];
      }
      expect(url.pathname).toBe("/v2/financeiro/caixa");
      expect(url.searchParams.get("comApropriacoes")).toBe("1");
      return [
        SALDO_ANTERIOR,
        mov(1, "500.00", "11/03/2026", { apropriacoes: [{ st_conta_cont: "1.1.1", vl_valor_mova: "500.00" }] }),
        mov(2, "-120.00", "11/04/2026", { apropriacoes: [{ st_conta_cont: "2.1.4", vl_valor_mova: "120.00" }] }),
        mov(3, "-1000.00", "11/05/2026", { fl_transferencia_trans: "1" }),
        mov(4, "-30.00", "11/06/2026", { st_cgc_sac: "52998224725" }),
        mov(5, "70.00", "", { fl_status_mov: "0" }),
      ];
    });
    const { json, text } = await chamar(fetch, "calcular_dre", { dataInicio: "01/11/2026", dataFim: "30/11/2026" });

    expect(json.regime).toBe("caixa");
    expect(json.plano).toEqual({ id: "2", nome: "Plano da imobiliária" });
    expect(json.receitas).toEqual({
      total: 500,
      contas: [{ codigo: "1.1", descricao: "Taxas de administração", valor: 500, lancamentos: 1 }],
    });
    expect(json.despesas.total).toBe(150);
    expect(json.resultado).toBe(350);
    expect(json.diagnostico).toMatchObject({
      lancamentos: 3,
      comCategoria: 2,
      semCategoria: 1,
      transferenciasIgnoradas: 1,
      naoLiquidadosIgnorados: 1,
      chamadasAPI: 4,
    });
    // Diagnóstico traz só nomes de campos, nunca valores.
    expect(json.diagnostico.camposDeUmLancamentoSemCategoria).toContain("st_cgc_sac");
    expect(text).not.toContain("52998224725");
    expect(json.observacoes.join(" ")).toMatch(/2 planos de contas/);
  });

  it("calcular_dre por competência: cobranças pela competência e contas a pagar pelo vencimento, sem repetir", async () => {
    const fetch = fetchPor((url) => {
      const p = url.pathname;
      const status = url.searchParams.get("status");
      const pagina = url.searchParams.get("pagina");
      if (p.endsWith("/planocontas")) return url.searchParams.get("id") ? PLANO : [{ id_planoconta_plc: "2" }];
      if (p.endsWith("/cobranca")) {
        expect(url.searchParams.get("dtFim")).toBe("01/30/2027"); // fim + 2 meses: vencimento vem depois da competência
        expect(url.searchParams.get("exibirComposicaoDosBoletos")).toBe("1");
        if (status !== "liquidadas" || pagina !== "1") return [];
        return [
          {
            id_recebimento_recb: "10",
            dt_competencia_recb: "11/01/2026",
            dt_vencimento_recb: "12/05/2026",
            vl_emitido_recb: "1000.00",
            vl_total_recb: "1100.00",
          },
          {
            id_recebimento_recb: "11",
            dt_competencia_recb: "12/01/2026",
            dt_vencimento_recb: "01/05/2027",
            vl_emitido_recb: "800.00",
          },
        ];
      }
      expect(p).toBe("/v2/financeiro/despesas");
      expect(url.searchParams.get("flstatus")).toBe("0");
      expect(url.searchParams.get("status")).toBeNull();
      // Página cheia na 1 e repetida na 2 (API que ignorasse a paginação): a busca para sem duplicar.
      const despesas = [
        {
          id_contabanco_mov: "20",
          vl_valor_mov: "-200.00",
          dt_vencimento_mov: "11/10/2026",
          fl_status_mov: "1",
          apropriacoes: [{ st_conta_cont: "2.1.4", vl_valor_mova: "200.00" }],
        },
        { id_contabanco_mov: "21", vl_valor_mov: "-50.00", dt_vencimento_mov: "11/12/2026", fl_status_mov: "0" },
      ];
      return [
        ...despesas,
        ...Array.from({ length: 198 }, (_, i) => ({ id_contabanco_mov: String(100 + i), vl_valor_mov: "0" })),
      ];
    });
    const { json } = await chamar(fetch, "calcular_dre", {
      dataInicio: "2026-11-01",
      dataFim: "2026-11-30",
      regime: "competencia",
      nivel: 3,
    });

    expect(json.receitas).toEqual({
      total: 1000,
      contas: [{ descricao: "Sem categoria", valor: 1000, lancamentos: 1 }],
    });
    expect(json.despesas).toEqual({
      total: 250,
      contas: [
        { codigo: "2.1.4", descricao: "Aluguel do escritório", valor: 200, lancamentos: 1 },
        { descricao: "Sem categoria", valor: 50, lancamentos: 1 },
      ],
    });
    expect(json.resultado).toBe(750);
    expect(json.observacoes.join(" ")).toMatch(/Competência aproximada/);
    const despesasChamadas = fetch.mock.calls.map(([u]) => new URL(u)).filter((u) => u.pathname.endsWith("/despesas"));
    expect(despesasChamadas.map((u) => u.searchParams.get("pagina"))).toEqual(["1", "2"]);
  });

  it("calcular_dre avisa quando nenhum lançamento tem categoria", async () => {
    const fetch = fetchPor((url) =>
      url.pathname.endsWith("/planocontas")
        ? url.searchParams.get("id")
          ? PLANO
          : [{ id_planoconta_plc: "1" }]
        : [mov(1, "10.00", "11/03/2026")],
    );
    const { json } = await chamar(fetch, "calcular_dre", {
      dataInicio: "01/11/2026",
      dataFim: "30/11/2026",
      idPlano: 1,
    });
    expect(json.observacoes.join(" ")).toMatch(/Nenhum lançamento veio com categoria/);
    // Com idPlano, a lista de planos não é consultada.
    expect(fetch.mock.calls.filter(([u]) => /planocontas(\?|$)/.test(u) && !/id=/.test(u))).toHaveLength(0);
  });
});
