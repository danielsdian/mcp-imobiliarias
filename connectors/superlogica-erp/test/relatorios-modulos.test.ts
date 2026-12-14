// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
import { describe, expect, it, vi } from "vitest";
import type { SuperlogicaClient } from "../src/client.js";
import { buscarCaixa, buscarPaginas, type Coleta, ehSaldoAnterior, lista } from "../src/relatorios/coleta.js";
import {
  diaDaApi,
  diaParaApi,
  fatiasMensais,
  r2,
  somarDias,
  somarMeses,
  valorNumerico,
} from "../src/relatorios/datas.js";
import { camposDe, carregarPlano, montarDre } from "../src/relatorios/dre.js";
import { calcularFluxoCaixa } from "../src/relatorios/fluxo.js";

type Respostas = (path: string, params: Record<string, unknown>) => unknown;

/** Cliente falso: só o que os módulos de relatório usam (getFinanceiro). */
function clienteFalso(responder: Respostas) {
  const getFinanceiro = vi.fn(async (path: string, params: Record<string, unknown> = {}) => responder(path, params));
  return { client: { getFinanceiro } as unknown as SuperlogicaClient, getFinanceiro };
}

const novaColeta = (): Coleta => ({ chamadas: 0, avisos: [] });

describe("datas: bordas do calendário", () => {
  it("somarMeses limita ao último dia do mês de destino, inclusive em ano bissexto", () => {
    expect(somarMeses("2026-01-31", 1)).toBe("2026-02-28");
    expect(somarMeses("2028-01-31", 1)).toBe("2028-02-29");
    expect(somarMeses("2026-11-15", 2)).toBe("2027-01-15");
    expect(somarMeses("2026-03-31", -1)).toBe("2026-02-28");
  });

  it("somarDias atravessa mês e ano", () => {
    expect(somarDias("2026-12-31", 1)).toBe("2027-01-01");
    expect(somarDias("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("fatiasMensais cobre um único dia e a virada de ano", () => {
    expect(fatiasMensais("2026-05-10", "2026-05-10")).toEqual([["2026-05-10", "2026-05-10"]]);
    expect(fatiasMensais("2026-12-20", "2027-01-05")).toEqual([
      ["2026-12-20", "2026-12-31"],
      ["2027-01-01", "2027-01-05"],
    ]);
    expect(fatiasMensais("2026-05-10", "2026-05-09")).toEqual([]);
  });

  it("diaParaApi e diaDaApi são inversas; diaDaApi ignora o que não é data", () => {
    expect(diaParaApi("2026-11-05")).toBe("11/05/2026");
    expect(diaDaApi(diaParaApi("2026-11-05"))).toBe("2026-11-05");
    expect(diaDaApi(20261105)).toBeUndefined();
    expect(diaDaApi("2026-11-05")).toBeUndefined();
  });

  it("valorNumerico trata números, infinitos e texto vazio", () => {
    expect(valorNumerico(12.5)).toBe(12.5);
    expect(valorNumerico(Number.POSITIVE_INFINITY)).toBe(0);
    expect(valorNumerico("  ")).toBe(0);
    expect(valorNumerico("1.234")).toBe(1.234);
    expect(valorNumerico("-1.234,50")).toBe(-1234.5);
  });

  it("r2 arredonda em centavos", () => {
    expect(r2(1.005 + 1e-9)).toBe(1.01);
    expect(r2(-2.344)).toBe(-2.34);
  });
});

describe("coleta: lista", () => {
  it("aceita array puro e o formato { data: [...] }, descartando o que não é objeto", () => {
    expect(lista([{ a: 1 }, 2, null, [3], "x"])).toEqual([{ a: 1 }]);
    expect(lista({ status: "200", data: [{ a: 1 }, null] })).toEqual([{ a: 1 }]);
    expect(lista({ data: "nada" })).toEqual([]);
    expect(lista(null)).toEqual([]);
    expect(lista(undefined)).toEqual([]);
  });
});

describe("coleta: buscarPaginas", () => {
  const pagina = (de: number, n: number) => Array.from({ length: n }, (_, i) => ({ id: de + i }));

  it("junta páginas até vir uma incompleta e envia sempre pagina e itensPorPagina", async () => {
    const { client, getFinanceiro } = clienteFalso((_p, params) =>
      params.pagina === 1 ? pagina(1, 3) : params.pagina === 2 ? pagina(4, 3) : pagina(7, 1),
    );
    const coleta = novaColeta();
    const itens = await buscarPaginas(client, "/despesas", { flstatus: 0 }, coleta, {
      itensPorPagina: 3,
      maxPaginas: 10,
      idCampo: "id",
    });
    expect(itens).toHaveLength(7);
    expect(coleta.chamadas).toBe(3);
    expect(coleta.avisos).toEqual([]);
    expect(getFinanceiro.mock.calls.map(([, p]) => (p as Record<string, unknown>).pagina)).toEqual([1, 2, 3]);
    expect(getFinanceiro.mock.calls[0][1]).toMatchObject({ flstatus: 0, itensPorPagina: 3 });
  });

  it("para quando a API repete a primeira página (rota que ignora a paginação)", async () => {
    const { client } = clienteFalso(() => pagina(1, 3));
    const coleta = novaColeta();
    const itens = await buscarPaginas(client, "/despesas", {}, coleta, {
      itensPorPagina: 3,
      maxPaginas: 10,
      idCampo: "id",
    });
    expect(itens).toHaveLength(3);
    expect(coleta.chamadas).toBe(2);
  });

  it("para na página vazia", async () => {
    const { client } = clienteFalso((_p, params) => (params.pagina === 1 ? pagina(1, 2) : []));
    const itens = await buscarPaginas(client, "/cobranca", {}, novaColeta(), {
      itensPorPagina: 2,
      maxPaginas: 10,
      idCampo: "id",
    });
    expect(itens).toHaveLength(2);
  });

  it("avisa que o total pode estar incompleto ao bater no limite de páginas", async () => {
    const { client } = clienteFalso((_p, params) => pagina((params.pagina as number) * 10, 2));
    const coleta = novaColeta();
    const itens = await buscarPaginas(client, "/cobranca", {}, coleta, {
      itensPorPagina: 2,
      maxPaginas: 3,
      idCampo: "id",
    });
    expect(itens).toHaveLength(6);
    expect(coleta.chamadas).toBe(3);
    expect(coleta.avisos).toHaveLength(1);
    expect(coleta.avisos[0]).toMatch(/\/cobranca: parou em 3 páginas/);
  });
});

describe("coleta: buscarCaixa", () => {
  const item = (id: string, conta = "1") => ({
    id_contabanco_mov: id,
    id_conta_cb: conta,
    vl_valor_mov: "10.00",
    fl_status_mov: "1",
  });
  const saldo = (valor: string) => ({
    id_contabanco_mov: "0",
    fl_status_mov: "-1",
    saldo: valor,
    st_historico_mov: "Saldo anterior",
  });

  it("reconhece a linha de saldo anterior pelo status ou pelo histórico", () => {
    expect(ehSaldoAnterior({ fl_status_mov: "-1" })).toBe(true);
    expect(ehSaldoAnterior({ id_contabanco_mov: "0", st_historico_mov: "SALDO ANTERIOR" })).toBe(true);
    expect(ehSaldoAnterior({ id_contabanco_mov: "5", st_historico_mov: "Saldo anterior" })).toBe(false);
    expect(ehSaldoAnterior({ fl_status_mov: "1" })).toBe(false);
  });

  it("usa o saldo anterior só da primeira fatia e conta cada lançamento uma vez", async () => {
    const { client, getFinanceiro } = clienteFalso((_p, params) =>
      params.dtInicio === "10/15/2026"
        ? [saldo("100.00"), item("1"), item("2")]
        : [saldo("999.00"), item("2"), item("3"), item("2", "2")],
    );
    const coleta = novaColeta();
    const { lancamentos, saldoInicial } = await buscarCaixa(client, "2026-10-15", "2026-11-30", { idConta: 7 }, coleta);
    expect(saldoInicial).toBe(100);
    // "2" repetido na mesma conta cai; na outra conta fica.
    expect(lancamentos.map((l) => `${l.id_contabanco_mov}|${l.id_conta_cb}`)).toEqual(["1|1", "2|1", "3|1", "2|2"]);
    expect(coleta.chamadas).toBe(2);
    expect(getFinanceiro.mock.calls[0]).toEqual([
      "/caixa",
      { dtInicio: "10/15/2026", dtFim: "10/31/2026", flcreditodebito: 0, idConta: 7 },
    ]);
    expect(getFinanceiro.mock.calls[1][1]).toMatchObject({ dtInicio: "11/01/2026", dtFim: "11/30/2026" });
  });

  it("deixa saldoInicial indefinido quando a API não manda o saldo anterior", async () => {
    const { client } = clienteFalso(() => [item("1")]);
    const r = await buscarCaixa(client, "2026-11-01", "2026-11-30", {}, novaColeta());
    expect(r.saldoInicial).toBeUndefined();
    expect(r.lancamentos).toHaveLength(1);
  });

  it("mantém lançamentos sem id (sem deduplicar)", async () => {
    const { client } = clienteFalso(() => [{ vl_valor_mov: "1" }, { vl_valor_mov: "1" }]);
    const r = await buscarCaixa(client, "2026-11-01", "2026-11-30", {}, novaColeta());
    expect(r.lancamentos).toHaveLength(2);
  });
});

describe("calcularFluxoCaixa: bordas", () => {
  const base = { fl_status_mov: "1", fl_transferencia_trans: "0", id_conta_cb: "1" };

  it("sem lançamentos, devolve totais zerados e sem saldo quando não há saldo inicial", () => {
    const r = calcularFluxoCaixa([], { inicio: "2026-11-01", fim: "2026-11-30", agrupamento: "mes" });
    expect(r.periodos).toEqual([]);
    expect(r.totais).toMatchObject({ entradas: 0, saidas: 0, liquido: 0, lancamentos: 0 });
    expect(r).not.toHaveProperty("saldoInicial");
    expect(r.totais).not.toHaveProperty("saldoFinal");
  });

  it("usa o vencimento de lançamento não liquidado e o põe à parte, fora dos totais", () => {
    const r = calcularFluxoCaixa(
      [
        { ...base, vl_valor_mov: "100", dt_liquidacao_mov: "11/03/2026" },
        { ...base, fl_status_mov: "0", vl_valor_mov: "-40", dt_vencimento_mov: "11/20/2026" },
      ],
      { inicio: "2026-11-01", fim: "2026-11-30", agrupamento: "mes", saldoInicial: 10 },
    );
    expect(r.totais).toMatchObject({ entradas: 100, saidas: 0, saldoFinal: 110 });
    expect(r.naoLiquidados).toMatchObject({ saidas: 40, lancamentos: 1 });
  });

  it("conta lançamentos sem data ou fora do período em ignoradosForaDoPeriodo", () => {
    const r = calcularFluxoCaixa(
      [
        { ...base, vl_valor_mov: "1" },
        { ...base, vl_valor_mov: "2", dt_liquidacao_mov: "10/31/2026" },
        { ...base, vl_valor_mov: "3", dt_liquidacao_mov: "12/01/2026" },
        { ...base, vl_valor_mov: "4", dt_liquidacao_mov: "11/15/2026" },
      ],
      { inicio: "2026-11-01", fim: "2026-11-30", agrupamento: "mes" },
    );
    expect(r.ignoradosForaDoPeriodo).toBe(3);
    expect(r.totais.entradas).toBe(4);
  });

  it("soma transferências no líquido sem tratá-las como entrada ou saída, e ordena as contas numericamente", () => {
    const r = calcularFluxoCaixa(
      [
        {
          ...base,
          id_conta_cb: "10",
          fl_transferencia_trans: "1",
          vl_valor_mov: "-50",
          dt_liquidacao_mov: "11/02/2026",
        },
        { ...base, id_conta_cb: "2", fl_transferencia_trans: "1", vl_valor_mov: "50", dt_liquidacao_mov: "11/02/2026" },
      ],
      { inicio: "2026-11-01", fim: "2026-11-30", agrupamento: "dia" },
    );
    expect(r.totais).toMatchObject({ entradas: 0, saidas: 0, transferencias: 0, liquido: 0 });
    expect(r.porConta.map((c) => c.idConta)).toEqual(["2", "10"]);
  });
});

describe("dre: bordas", () => {
  it("montarDre com lista vazia não divide por zero", () => {
    const dre = montarDre([], new Map(), 2);
    expect(dre.resultado).toBe(0);
    expect(dre.margem).toBeUndefined();
    expect(dre.contagem).toEqual({ lancamentos: 0, comCategoria: 0, semCategoria: 0 });
  });

  it("montarDre separa entradas e saídas sem categoria e ignora linhas zeradas", () => {
    const dre = montarDre(
      [
        { valor: 100, apropriacoes: [{ valor: 100 }] },
        { valor: -30, apropriacoes: [{ valor: -30 }] },
        { valor: 5, apropriacoes: [{ codigo: "1.1", valor: 5 }] },
        { valor: -5, apropriacoes: [{ codigo: "1.1", valor: -5 }] },
      ],
      new Map(),
      2,
    );
    expect(dre.receitas.contas).toEqual([{ descricao: "Sem categoria", valor: 100, lancamentos: 1 }]);
    expect(dre.despesas.contas).toEqual([{ descricao: "Sem categoria", valor: 30, lancamentos: 1 }]);
    expect(dre.resultado).toBe(70);
    expect(dre.contagem).toMatchObject({ comCategoria: 2, semCategoria: 2 });
  });

  it("camposDe lista só nomes de campos, marcando objetos aninhados, nunca valores", () => {
    const campos = camposDe({ z: "segredo", a: { x: 1 }, m: ["y"], n: null });
    expect(campos).toEqual(["a{}", "m{}", "n", "z"]);
    expect(JSON.stringify(campos)).not.toContain("segredo");
  });

  it("carregarPlano com idPlano pede só esse plano e não avisa sobre vários planos", async () => {
    const { client, getFinanceiro } = clienteFalso(() => [{ st_conta_cont: "1", st_descricao_cont: "Receitas" }]);
    const coleta = novaColeta();
    const plano = await carregarPlano(client, 9, new Set(["1"]), coleta);
    expect(plano.id).toBe("9");
    expect(plano.contas.get("1")?.descricao).toBe("Receitas");
    expect(getFinanceiro).toHaveBeenCalledTimes(1);
    expect(getFinanceiro).toHaveBeenCalledWith("/planocontas", { id: "9" });
    expect(coleta.avisos).toEqual([]);
  });

  it("carregarPlano escolhe o plano que mais casa, avisa e limita a 5 candidatos", async () => {
    const planos = Array.from({ length: 7 }, (_, i) => ({
      id_planoconta_plc: String(i + 1),
      st_nome_plc: `Plano ${i + 1}`,
    }));
    const { client, getFinanceiro } = clienteFalso((_p, params) => {
      if (params.id === undefined) return planos;
      return params.id === "3" ? [{ st_conta_cont: "1" }, { st_conta_cont: "2" }] : [{ st_conta_cont: "1" }];
    });
    const coleta = novaColeta();
    const plano = await carregarPlano(client, undefined, new Set(["1", "2"]), coleta);
    expect(plano).toMatchObject({ id: "3", nome: "Plano 3" });
    expect(getFinanceiro).toHaveBeenCalledTimes(1 + 5);
    expect(coleta.avisos[0]).toMatch(/5 planos de contas.*usado o 3/);
    expect(coleta.chamadas).toBe(6);
  });

  it("carregarPlano sem nenhum plano devolve contas vazias", async () => {
    const { client } = clienteFalso(() => []);
    const plano = await carregarPlano(client, undefined, new Set(["1"]), novaColeta());
    expect(plano.id).toBeUndefined();
    expect(plano.contas.size).toBe(0);
  });
});
