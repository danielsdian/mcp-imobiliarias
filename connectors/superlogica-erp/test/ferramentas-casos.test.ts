// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  naLista,
  principais,
  type SuperlogicaToolSpec,
  selecionarCampos,
  toSuperlogicaDate,
} from "../src/ferramentas/comum.js";
import { FERRAMENTAS_FINANCEIRO } from "../src/ferramentas/financeiro.js";
import { FERRAMENTAS_IMOBILIARIA } from "../src/ferramentas/imobiliaria.js";

const spec = (lista: SuperlogicaToolSpec[], nome: string): SuperlogicaToolSpec => {
  const s = lista.find((t) => t.name === nome);
  if (!s) throw new Error(`ferramenta ${nome} não encontrada`);
  return s;
};

describe("comum: conversões e recortes", () => {
  it("toSuperlogicaDate converte DD/MM/AAAA e deixa outro formato como veio", () => {
    expect(toSuperlogicaDate("30/11/2026")).toBe("11/30/2026");
    expect(toSuperlogicaDate("2026-11-30")).toBe("11/30/2026");
    expect(toSuperlogicaDate("novembro")).toBe("novembro");
    expect(toSuperlogicaDate("")).toBeUndefined();
    expect(toSuperlogicaDate(5)).toBeUndefined();
  });

  it("principais só desliga com false explícito", () => {
    expect(principais({ apenasColunasPrincipais: false })).toBe(0);
    expect(principais({})).toBe(1);
  });

  it("naLista trata o formato embrulhado (sem a sessão) e devolve outros formatos sem mudança", () => {
    const dobrar = (l: unknown[]) => l.map((n) => (n as number) * 2);
    expect(naLista({ status: "200", session: "abc", data: [1, 2] }, dobrar)).toEqual({ status: "200", data: [2, 4] });
    expect(naLista({ status: "200" }, dobrar)).toEqual({ status: "200" });
    expect(naLista(null, dobrar)).toBeNull();
    expect(naLista("texto", dobrar)).toBe("texto");
  });

  it("selecionarCampos mantém itens que não são objetos", () => {
    expect(selecionarCampos([null, 3, { a: 1, b: 2 }], ["a"])).toEqual([null, 3, { a: 1 }]);
  });
});

describe("financeiro: consultas e recortes", () => {
  it("listar_clientes_por_situacao recorta inadimplentes, com e sem cobranças, e respeita completo", () => {
    const s = spec(FERRAMENTAS_FINANCEIRO, "listar_clientes_por_situacao");
    const dados = [
      null,
      { id_sacado_sac: "1", st_nome_sac: "Fulano", campo_extra_x: "y", recebimento: [{ id_recebimento_recb: "9" }] },
      { id_sacado_sac: "2", st_nome_sac: "Beltrano", recebimento: "nada" },
    ];
    const recortado = s.transform!(dados, { situacao: "inadimplentes" }) as Array<Record<string, unknown> | null>;
    expect(recortado[0]).toBeNull();
    expect(recortado[1]).toMatchObject({ id_sacado_sac: "1", recebimento: [{ id_recebimento_recb: "9" }] });
    expect(recortado[1]).not.toHaveProperty("campo_extra_x");
    expect(recortado[2]).not.toHaveProperty("recebimento");

    const completo = s.transform!(dados, { situacao: "inadimplentes", completo: true }) as unknown[];
    expect(completo[1]).toHaveProperty("campo_extra_x");

    expect(s.toQuery!({ situacao: "adimplentes", clientes: [1, 2] })).toMatchObject({ ids: "1,2" });
    expect(s.toQuery!({ situacao: "inadimplentes", clientes: [3] })).toMatchObject({ CLIENTES: [3] });
  });

  it("consultar_extrato_caixa traduz o tipo em flcreditodebito", () => {
    const s = spec(FERRAMENTAS_FINANCEIRO, "consultar_extrato_caixa");
    expect(s.toQuery!({ tipo: "creditos" }).flcreditodebito).toBe(1);
    expect(s.toQuery!({ tipo: "debitos" }).flcreditodebito).toBe(2);
    expect(s.toQuery!({}).flcreditodebito).toBe(0);
  });

  it("listar_contas_a_pagar traduz o status em flstatus", () => {
    const s = spec(FERRAMENTAS_FINANCEIRO, "listar_contas_a_pagar");
    expect(s.toQuery!({ status: "liquidadas" }).flstatus).toBe(1);
    expect(s.toQuery!({ status: "pendentes" }).flstatus).toBe(2);
    expect(s.toQuery!({ status: "todas" }).flstatus).toBe(0);
    expect(s.toQuery!({}).flstatus).toBeUndefined();
  });
});

describe("imobiliária: rota de listar_pessoas", () => {
  it("usa /pessoas sem papel e para um papel desconhecido", () => {
    const s = spec(FERRAMENTAS_IMOBILIARIA, "listar_pessoas");
    expect(s.pathFor!({})).toBe("/pessoas");
    expect(s.pathFor!({ papel: "outro" })).toBe("/pessoas");
    expect(s.pathFor!({ papel: "fiadores" })).toBe("/fiadores");
  });
});

describe("index: ponto de entrada", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
    vi.doUnmock("@mcp-imobiliarias/core/entrada.js");
  });

  it("chama iniciar com o nome do servidor e um construtor que lê a configuração", async () => {
    const iniciar = vi.fn();
    vi.doMock("@mcp-imobiliarias/core/entrada.js", () => ({ iniciar }));
    vi.stubEnv("SUPERLOGICA_APP_TOKEN", "token-de-teste");
    vi.stubEnv("SUPERLOGICA_ACCESS_TOKEN", "acesso-de-teste");
    await import("../src/index.js");
    expect(iniciar).toHaveBeenCalledTimes(1);
    const [nome, construir] = iniciar.mock.calls[0];
    expect(typeof nome).toBe("string");
    const montado = construir();
    expect(typeof montado.criar).toBe("function");
    expect(typeof montado.summary).toBe("string");
  });
});
