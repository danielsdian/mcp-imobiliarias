// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/** Casos de borda de consultar_situacao_imovel e consultar_situacao_pessoa: buscas ambíguas, formatos e partes que falham. */

import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { describe, expect, it } from "vitest";
import { routeFetch } from "../../../test-utils/helpers.js";
import { escalares, lista } from "../src/resumos.js";
import { createErpServer } from "../src/server.js";
import { ERP_CONFIG } from "./fixtures.js";

async function chamar(fetch: ReturnType<typeof routeFetch>, name: string, args: Record<string, unknown>) {
  const server = createErpServer(ERP_CONFIG, fetch);
  const client = new Client({ name: "teste", version: "0.0.0" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  const r = await client.callTool({ name, arguments: args });
  return JSON.parse((r.content as Array<{ text: string }>)[0].text);
}

const embrulhar = (data: unknown[]) => ({ status: "200", data });

describe("lista e escalares", () => {
  it("lista aceita os dois formatos e descarta o que não é registro", () => {
    expect(lista(null)).toEqual([]);
    expect(lista("texto")).toEqual([]);
    expect(lista({ data: "não é lista" })).toEqual([]);
    expect(lista([1, null, [2], { a: 1 }])).toEqual([{ a: 1 }]);
    expect(lista({ data: [{ b: 2 }] })).toEqual([{ b: 2 }]);
  });

  it("escalares tira listas, objetos e campos *_formatado", () => {
    expect(escalares({ a: 1, b: null, c: { x: 1 }, d: [1], nome_formatado: "<b>x</b>" })).toEqual({ a: 1, b: null });
  });
});

describe("consultar_situacao_pessoa", () => {
  const PESSOA = { id_pessoa_pes: "35", st_nome_pes: "Fulana Exemplo", id_sacado_sac: "0" };

  it("pelo ID: sem cadastro de cliente, não busca cobranças; contratos sem lista de pessoas valem", async () => {
    const fetch = routeFetch([
      [/\/pessoas\?id=35/, embrulhar([{ id_pessoa_pes: "99" }, PESSOA])],
      [/\/contratos\?/, embrulhar([{ id_contrato_con: "1" }])],
      [/\/imoveis\?/, embrulhar([{ id_imovel_imo: "5", st_identificador_imo: "CA0005" }])],
      [/\/imoveisdespesa\?/, embrulhar([{ id_proprietariodebito_imod: "35", vl_valor_imod: "-10" }])],
    ]);
    const r = await chamar(fetch, "consultar_situacao_pessoa", { id: 35 });
    expect(r.pessoa).toMatchObject({ id_pessoa_pes: "35", link_erp: expect.stringContaining("/pessoas/id/35") });
    expect(r.cobrancasPendentes).toEqual({ total: 0, aviso: "pessoa sem cadastro de cliente (id_sacado_sac) no ERP" });
    expect(r.contratosComoInquilino.total).toBe(1);
    expect(r.imoveisComoProprietario.total).toBe(1);
    expect(r.repassesPendentes.total).toBe(1);
    expect(fetch.mock.calls.some(([u]) => String(u).includes("/cobrancas"))).toBe(false);
  });

  it("pelo ID que não existe: pessoa não encontrada", async () => {
    const fetch = routeFetch([[/\/pessoas\?/, embrulhar([])]]);
    expect(await chamar(fetch, "consultar_situacao_pessoa", { id: 1 })).toEqual({ erro: "Pessoa não encontrada." });
  });

  it("pelo nome com um só resultado, usa esse mesmo sem nome igual", async () => {
    const fetch = routeFetch([[/\/pessoas\?/, embrulhar([PESSOA])]]);
    const r = await chamar(fetch, "consultar_situacao_pessoa", { nome: "fulana" });
    expect(r.pessoa.id_pessoa_pes).toBe("35");
  });

  it("pelo nome com vários resultados: escolhe o nome exato ou devolve candidatos", async () => {
    const varios = [PESSOA, { id_pessoa_pes: "36", st_nome_pes: "Fulana Exemplo Filha" }, { id_pessoa_pes: "37" }];
    const fetch = routeFetch([[/\/pessoas\?/, embrulhar(varios)]]);
    expect((await chamar(fetch, "consultar_situacao_pessoa", { nome: " fulana exemplo " })).pessoa.id_pessoa_pes).toBe(
      "35",
    );
    const ambiguo = await chamar(fetch, "consultar_situacao_pessoa", { nome: "Fulana" });
    expect(ambiguo.erro).toBe("Mais de uma pessoa encontrada.");
    expect(ambiguo.candidatos).toHaveLength(3);
  });
});

describe("consultar_situacao_imovel", () => {
  const IMOVEL = { id_imovel_imo: "183", st_identificador_imo: "AP0038" };

  it("pelo código sem resultado: não encontrado e sem lista de parecidos", async () => {
    const fetch = routeFetch([[/\/imoveis\?/, embrulhar([{ id_imovel_imo: "1" }])]]);
    const r = await chamar(fetch, "consultar_situacao_imovel", { codigo: "XX9999" });
    expect(r.erro).toBe("Imóvel não encontrado com esse código ou ID.");
    expect(r.parecidos).toEqual([{ id_imovel_imo: "1" }]);
    const vazio = routeFetch([[/\/imoveis\?/, embrulhar([])]]);
    expect(await chamar(vazio, "consultar_situacao_imovel", { codigo: "XX9999" })).toEqual({
      erro: "Imóvel não encontrado com esse código ou ID.",
    });
  });

  it("vários contratos ativos, vistoria pelo id_imovel_imo e manutenção sem situação", async () => {
    const fetch = routeFetch([
      [/\/imoveis\?/, embrulhar([IMOVEL])],
      [
        /\/contratos\?/,
        embrulhar([
          { id_contrato_con: "1", id_imovel_imo: "183" },
          { id_contrato_con: "2", id_imovel_imo: "183", inquilinos: [] },
        ]),
      ],
      [/\/imoveisdespesa\?/, embrulhar([{ vl_valor_imod: "5" }])],
      [/\/manutencoes\?/, embrulhar([{ id_manutencao_man: "9", id_imovel_imo: "183", dt_criacao_man: "x" }])],
      [/\/vistorias\?/, embrulhar([{ id_vistoria_vis: "3", id_imovel_imo: "183", dt_vistoria_vis: "01/02/2026" }])],
      [/\/cobrancas\?/, embrulhar([])],
    ]);
    const r = await chamar(fetch, "consultar_situacao_imovel", { id: 183 });
    expect(r.proprietarios).toBeUndefined();
    expect(r.contratoAtivo).toMatchObject({ id_contrato_con: "1" });
    expect(r.contratoAtivo.inquilinos).toBeUndefined();
    expect(r.outrosContratosAtivos).toEqual([{ id_contrato_con: "2", id_imovel_imo: "183" }]);
    expect(r.manutencoes.provavelmenteEmAberto.total).toBe(1);
    expect(r.repassesPendentes.total).toBe(1);
    expect(r.ultimaVistoria).toMatchObject({ id_vistoria_vis: "3" });
  });

  it("sem contrato ativo, ou com a leitura de contratos falhando, as outras partes seguem", async () => {
    const semContrato = routeFetch([
      [/\/imoveis\?/, embrulhar([IMOVEL])],
      [/\/contratos\?/, embrulhar([])],
      [/\/imoveisdespesa\?/, embrulhar([])],
      [/\/manutencoes\?/, embrulhar([])],
      [/\/vistorias\?/, embrulhar([])],
    ]);
    const r = await chamar(semContrato, "consultar_situacao_imovel", { codigo: "ap0038" });
    expect(r.contratoAtivo).toBe("nenhum contrato ativo");
    expect(r.cobrancasPendentes).toEqual({ total: 0 });
    expect(r.ultimaVistoria).toBe("nenhuma vistoria encontrada");

    const falhando = routeFetch([[/\/imoveis\?/, embrulhar([IMOVEL])]]);
    const f = await chamar(falhando, "consultar_situacao_imovel", { id: 183 });
    expect(f.contratoAtivo).toEqual({ erro: expect.any(String) });
    expect(f.outrosContratosAtivos).toBeUndefined();
    expect(f.cobrancasPendentes).toEqual({ total: 0 });
  });
});
