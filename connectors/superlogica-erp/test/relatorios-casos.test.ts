// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
import { describe, expect, it, vi } from "vitest";
import type { SuperlogicaClient } from "../src/client.js";
import { buscarCaixa, type Coleta, ehLiquidado } from "../src/relatorios/coleta.js";
import { diaDaEntrada } from "../src/relatorios/datas.js";
import { apropriacoesDe, carregarPlano, contasDoPlano, montarDre } from "../src/relatorios/dre.js";
import { relatorioTools } from "../src/relatorios/ferramentas.js";
import { calcularFluxoCaixa } from "../src/relatorios/fluxo.js";

type Respostas = (path: string, params: Record<string, unknown>) => unknown;

function clienteFalso(responder: Respostas) {
  const getFinanceiro = vi.fn(async (path: string, params: Record<string, unknown> = {}) => responder(path, params));
  return { client: { getFinanceiro } as unknown as SuperlogicaClient, getFinanceiro };
}

const novaColeta = (): Coleta => ({ chamadas: 0, avisos: [] });

interface Resultado {
  plano?: unknown;
  receitas: { total: number };
  despesas: { total: number };
  diagnostico: { lancamentos?: number; camposDeUmLancamentoSemCategoria?: string[] };
  observacoes: string[];
  porConta: unknown[];
}

function ferramenta(client: SuperlogicaClient, nome: string) {
  const t = relatorioTools(client).find((f) => f.name === nome);
  if (!t) throw new Error(nome);
  return t.run as (args: Record<string, unknown>) => Promise<Resultado>;
}

describe("datas e coleta: bordas", () => {
  it("diaDaEntrada aceita DD/MM/AAAA e recusa outro formato", () => {
    expect(diaDaEntrada("05/11/2026")).toBe("2026-11-05");
    expect(() => diaDaEntrada("2026/11/05")).toThrow(/Data inválida: 2026\/11\/05\. Use/);
  });

  it("ehLiquidado sem status é falso", () => {
    expect(ehLiquidado({})).toBe(false);
  });

  it("buscarCaixa conta uma vez o lançamento repetido entre fatias, mesmo sem conta", async () => {
    const { client } = clienteFalso(() => [{ id_contabanco_mov: "7", vl_valor_mov: "10" }]);
    const coleta = novaColeta();
    const { lancamentos } = await buscarCaixa(client, "2026-10-01", "2026-11-30", {}, coleta);
    expect(lancamentos).toHaveLength(1);
    expect(coleta.chamadas).toBe(2);
  });
});

describe("dre: leitura do plano e apropriações", () => {
  it("contasDoPlano ignora contas sem código e aceita código numérico", () => {
    const mapa = contasDoPlano([
      { st_conta_cont: "  ", st_descricao_cont: "vazia" },
      { st_conta_cont: 3, st_descricao_cont: "Receitas" },
      { st_conta_cont: "3.1", st_descricao_cont: { x: 1 } },
    ]);
    expect([...mapa.keys()]).toEqual(["3", "3.1"]);
    expect(mapa.get("3.1")?.descricao).toBeUndefined();
  });

  it("apropriacoesDe procura em listas aninhadas e pula valores soltos", () => {
    const item = {
      composicao: [
        "texto solto",
        [[{ st_conta_cont: "1.1", st_descricao_cont: "Aluguel", vl_valor: "60" }]],
        { grupo: { st_conta_cont: "1.2", vl_valor: "40" } },
      ],
    };
    expect(apropriacoesDe(item, 100)).toEqual([
      { codigo: "1.1", descricao: "Aluguel", valor: 60 },
      { codigo: "1.2", descricao: undefined, valor: 40 },
    ]);
  });

  it("montarDre usa a descrição da apropriação, ou o código, quando o plano não tem a conta", () => {
    const dre = montarDre(
      [
        {
          valor: 100,
          apropriacoes: [
            { codigo: "4.1", descricao: "Comissões", valor: 60 },
            { codigo: "4.1", descricao: "Comissões", valor: 40 },
          ],
        },
        { valor: 30, apropriacoes: [{ codigo: "5.2.9", descricao: "Detalhe", valor: 30 }] },
      ],
      new Map(),
      2,
    );
    expect(dre.receitas.contas).toEqual([
      { codigo: "4.1", descricao: "Comissões", valor: 100, lancamentos: 1 },
      { codigo: "5.2", descricao: "5.2", valor: 30, lancamentos: 1 },
    ]);
  });

  it("carregarPlano descarta planos sem ID e avisa quando o escolhido não tem nome", async () => {
    const { client } = clienteFalso((_path, params) =>
      params.id
        ? [{ st_conta_cont: "1.1" }]
        : [{ id_planoconta_plc: "" }, { id_planoconta_plc: 4 }, { id_planoconta_plc: 5 }],
    );
    const coleta = novaColeta();
    const plano = await carregarPlano(client, undefined, new Set(["1.1"]), coleta);
    expect(plano.id).toBe("4");
    expect(coleta.avisos[0]).toMatch(/2 planos de contas; foi usado o 4 \(sem nome\)/);
  });
});

describe("calcular_dre: filtros dos lançamentos", () => {
  it("por competência: repete, sem data, fora do período, zerados e transferências", async () => {
    const { client } = clienteFalso((path, params) => {
      if (path === "/planocontas") return params.id ? [] : [];
      if (path === "/cobranca") {
        if (params.pagina !== 1) return [];
        return [
          { id_recebimento_recb: "1", dt_vencimento_recb: "11/10/2026", vl_total_recb: "100" },
          { id_recebimento_recb: "2", dt_competencia_recb: "09/01/2026", vl_emitido_recb: "50" },
          { id_recebimento_recb: "3", dt_competencia_recb: "11/02/2026", vl_emitido_recb: "0" },
          { id_recebimento_recb: "4", vl_emitido_recb: "70" },
        ];
      }
      if (params.pagina !== 1) return [];
      return [
        { id_contabanco_mov: "8", vl_valor_mov: "-20", dt_vencimento_mov: "11/03/2026" },
        { id_contabanco_mov: "8", vl_valor_mov: "-20", dt_vencimento_mov: "11/03/2026" },
        { id_contabanco_mov: "9", vl_valor_mov: "-500", fl_transferencia_trans: "1" },
        { id_contabanco_mov: "10", vl_valor_mov: "-15", dt_vencimento_mov: "12/20/2026" },
        { id_contabanco_mov: "11", vl_valor_mov: "0", dt_vencimento_mov: "11/05/2026" },
        { vl_valor_mov: "-5" },
      ];
    });
    const json = await ferramenta(
      client,
      "calcular_dre",
    )({
      dataInicio: "2026-11-01",
      dataFim: "2026-11-30",
      regime: "competencia",
    });
    expect(json.plano).toBeUndefined();
    expect(json.receitas.total).toBe(100);
    expect(json.despesas.total).toBe(25);
    expect(json.diagnostico).toMatchObject({ lancamentos: 3, transferenciasIgnoradas: 1 });
    expect(json.diagnostico.camposDeUmLancamentoSemCategoria).toBeDefined();
  });

  it("por caixa: lançamento liquidado fora do período e zerado não entram", async () => {
    const { client } = clienteFalso((path, params) => {
      if (path === "/planocontas") return params.id ? [] : [{ id_planoconta_plc: "1" }];
      return [
        { id_contabanco_mov: "1", fl_status_mov: "1", vl_valor_mov: "40", dt_liquidacao_mov: "10/15/2026" },
        { id_contabanco_mov: "2", fl_status_mov: "1", vl_valor_mov: "0", dt_liquidacao_mov: "11/15/2026" },
        { id_contabanco_mov: "3", fl_status_mov: "1", vl_valor_mov: "25", dt_liquidacao_mov: "11/16/2026" },
      ];
    });
    const json = await ferramenta(client, "calcular_dre")({ dataInicio: "01/11/2026", dataFim: "30/11/2026" });
    expect(json.receitas.total).toBe(25);
    expect(json.diagnostico.lancamentos).toBe(1);
  });
});

describe("calcular_fluxo_caixa: sem saldo anterior", () => {
  it("avisa que os saldos finais não foram calculados e agrupa lançamentos sem conta", async () => {
    const { client } = clienteFalso(() => [
      { id_contabanco_mov: "1", fl_status_mov: "1", vl_valor_mov: "40", dt_liquidacao_mov: "11/15/2026" },
    ]);
    const json = await ferramenta(client, "calcular_fluxo_caixa")({ dataInicio: "2026-11-01", dataFim: "2026-11-30" });
    expect(json.observacoes).toContain("A API não trouxe o saldo anterior: os saldos finais não foram calculados.");
    expect(json.porConta).toEqual([expect.objectContaining({ entradas: 40 })]);
  });

  it("calcularFluxoCaixa agrupa por conta desconhecida quando falta id_conta_cb", () => {
    const fluxo = calcularFluxoCaixa(
      [{ id_contabanco_mov: "1", fl_status_mov: "1", vl_valor_mov: "-10", dt_liquidacao_mov: "11/02/2026" }],
      { inicio: "2026-11-01", fim: "2026-11-30", agrupamento: "mes", saldoInicial: 100 },
    );
    expect(fluxo.porConta).toHaveLength(1);
  });
});
