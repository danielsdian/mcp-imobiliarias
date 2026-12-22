// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { describe, expect, it, vi } from "vitest";
import { routeFetch } from "../../../test-utils/helpers.js";
import { READ_ONLY_PATHS } from "../src/client.js";
import { linkErp, ordemData, ROTAS_RESUMOS } from "../src/resumos.js";
import { createErpServer } from "../src/server.js";
import { ERP_CONFIG } from "./fixtures.js";

async function connect(fetch: ReturnType<typeof routeFetch>) {
  const server = createErpServer(ERP_CONFIG, fetch);
  const client = new Client({ name: "teste", version: "0.0.0" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  return client;
}

function json(result: Awaited<ReturnType<Client["callTool"]>>) {
  return JSON.parse((result.content as Array<{ type: string; text: string }>)[0].text);
}

const embrulhar = (data: unknown[]) => ({ status: "200", session: "abc", data });
const CPF = "52998224725";

/** Dados fictícios no formato da API real (formato embrulhado, IDs como texto). */
const IMOVEL = {
  id_imovel_imo: "183",
  st_identificador_imo: "AP0038",
  st_endereco_imo: "Rua Exemplo",
  st_numero_imo: "10",
  st_cidade_imo: "Cidade Exemplo",
  vl_aluguel_imo: "1500.00",
  nome_formatado: "<span>html</span>",
  proprietarios_beneficiarios: [
    {
      id_pessoa_pes: "35",
      st_nome_pes: "Proprietária Exemplo",
      st_cnpj_pes: CPF,
      st_celular_pes: "11900000000",
      fl_principal_prb: "1",
    },
  ],
};
const CONTRATO = {
  id_contrato_con: "348",
  codigo_contrato: "AP0038/2",
  id_imovel_imo: "183",
  vl_aluguel_con: "1715.37",
  dt_inicio_con: "07/09/2020",
  tx_adm_con: "8.00",
  fl_reterir_con: "-1",
  inquilinos: [
    {
      id_pessoa_pes: "744",
      id_sacado_sac: "772",
      st_nomeinquilino: "Inquilino Exemplo",
      st_cnpj_pes: CPF,
      st_rg_pes: "123",
    },
  ],
};
const MANUTENCOES = [
  {
    id_manutencao_man: "1",
    id_imovel_imo: "183",
    st_descricao_man: "x".repeat(500),
    dt_criacao_man: "01/10/2026",
    fl_desativada_man: "0",
    fl_situacao_man: "1",
  },
  {
    id_manutencao_man: "2",
    id_imovel_imo: "183",
    st_descricao_man: "mais nova",
    dt_criacao_man: "11/02/2026",
    fl_desativada_man: "0",
    fl_situacao_man: "6",
  },
  {
    id_manutencao_man: "3",
    id_imovel_imo: "183",
    st_descricao_man: "desativada",
    dt_criacao_man: "12/01/2026",
    fl_desativada_man: "1",
  },
  {
    id_manutencao_man: "4",
    id_imovel_imo: "999",
    st_descricao_man: "outro imóvel",
    dt_criacao_man: "12/05/2026",
    fl_desativada_man: "0",
  },
];
const VISTORIAS = [
  { id_vistoria_vis: "10", id_imovel_vis: "183", dt_vistoria_vis: "07/09/2020 00:00:00", fl_tipo_vis: "1" },
  {
    id_vistoria_vis: "11",
    id_imovel_vis: "183",
    dt_vistoria_vis: "12/11/2025 00:00:00",
    fl_tipo_vis: "3",
    st_vistoriador: "Vistoriador",
  },
  { id_vistoria_vis: "12", id_imovel_vis: "322", dt_vistoria_vis: "12/12/2026 00:00:00", fl_tipo_vis: "1" },
];
const REPASSES = [
  {
    id_imovel_imo: "183",
    id_proprietariocredito_imod: "35",
    nome_proprietariocredito_imod: "Proprietária Exemplo",
    vl_valor_imod: "1500.00",
    fl_status_imod: "0",
  },
  { id_imovel_imo: "183", id_proprietariocredito_imod: "35", id_repasse_rep: "77", vl_valor_imod: "10.00" },
];
const COBRANCAS = [
  {
    id_recebimento_recb: "500",
    vl_total_recb: "1715.37",
    dt_vencimento_recb: "12/10/2026",
    compo_recebimento: [{ x: 1 }],
  },
];

function rotasImovel() {
  return routeFetch([
    [/\/imoveis\?/, embrulhar([IMOVEL, { ...IMOVEL, id_imovel_imo: "184", st_identificador_imo: "AP00381" }])],
    [/\/contratos\?/, embrulhar([CONTRATO])],
    [/\/imoveisdespesa\?/, embrulhar(REPASSES)],
    [/\/manutencoes\?/, embrulhar(MANUTENCOES)],
    [/\/vistorias\?/, embrulhar(VISTORIAS)],
    [/\/cobrancas\?/, embrulhar(COBRANCAS)],
  ]);
}

describe("consultar_situacao_imovel", () => {
  it("acha o imóvel pelo código exato e junta contrato, cobranças, repasses, manutenções e vistoria", async () => {
    const fetch = rotasImovel();
    const client = await connect(fetch);
    const r = await client.callTool({ name: "consultar_situacao_imovel", arguments: { codigo: "ap0038" } });
    expect(r.isError).toBeFalsy();
    const s = json(r);

    expect(s.imovel).toMatchObject({ id_imovel_imo: "183", st_identificador_imo: "AP0038" });
    expect(s.imovel).not.toHaveProperty("nome_formatado");
    expect(s.proprietarios[0]).toMatchObject({ id_pessoa_pes: "35", st_celular_pes: "11900000000" });
    expect(s.contratoAtivo).toMatchObject({ id_contrato_con: "348", vl_aluguel_con: "1715.37" });
    expect(s.contratoAtivo).not.toHaveProperty("fl_reterir_con");
    expect(s.contratoAtivo.inquilinos[0]).toEqual({
      id_pessoa_pes: "744",
      id_sacado_sac: "772",
      st_nomeinquilino: "Inquilino Exemplo",
    });

    expect(s.cobrancasPendentes.total).toBe(1);
    expect(s.cobrancasPendentes.itens[0]).not.toHaveProperty("compo_recebimento");
    // Só o repasse sem id_repasse_rep, com o nome do proprietário oculto.
    expect(s.repassesPendentes.total).toBe(1);
    expect(s.repassesPendentes.itens[0].nome_proprietariocredito_imod).toBe("[OCULTO]");
    // Manutenções do imóvel, sem as desativadas, da mais nova para a mais antiga e com descrição resumida.
    expect(s.manutencoes.total).toBe(2);
    expect(s.manutencoes.recentes.map((m: { id_manutencao_man: string }) => m.id_manutencao_man)).toEqual(["2", "1"]);
    expect(s.manutencoes.recentes[1].st_descricao_man.length).toBeLessThan(310);
    // Situação 6 parece "concluída" na API real: as demais aparecem como provavelmente em aberto.
    expect(s.manutencoes.provavelmenteEmAberto.total).toBe(1);
    expect(s.manutencoes.provavelmenteEmAberto.itens[0].id_manutencao_man).toBe("1");
    // Links montados sem chamar a API (a rota de impressão registra uma impressão no ERP).
    expect(s.imovel.link_erp).toBe("https://api.exemplo.test/imobiliaria/imoveis/id/183");
    expect(s.contratoAtivo.link_erp).toBe("https://api.exemplo.test/imobiliaria/contratos/id/348");
    expect(s.ultimaVistoria).toMatchObject({ id_vistoria_vis: "11", st_vistoriador: "Vistoriador" });

    // Nenhum documento sem máscara.
    expect(JSON.stringify(s)).not.toContain(CPF);

    const urls = fetch.mock.calls.map(([u]) => new URL(u));
    const busca = urls.find((u) => u.pathname.endsWith("/imoveis"))!;
    expect(busca.searchParams.get("pesquisa")).toBe("ap0038");
    const contratos = urls.find((u) => u.pathname.endsWith("/contratos"))!;
    expect(contratos.searchParams.getAll("idImoveis[]")).toEqual(["183"]);
    expect(contratos.searchParams.get("comStatus")).toBe("ativos");
    expect(contratos.searchParams.get("comDadosDosInquilinos")).toBe("1");
    const cobrancas = urls.find((u) => u.pathname.endsWith("/cobrancas"))!;
    expect(cobrancas.searchParams.get("idLabel")).toBe("348");
    expect(cobrancas.searchParams.get("status")).toBe("pendentes");
    const repasses = urls.find((u) => u.pathname.endsWith("/imoveisdespesa"))!;
    expect(repasses.searchParams.get("apenasNaoRepassadas")).toBe("1");
    expect(repasses.searchParams.get("ID_IMOVEL_IMO")).toBe("183");
    for (const [, init] of fetch.mock.calls) expect(init?.method).toBe("GET");
  });

  it("devolve parecidos quando o código não bate exatamente", async () => {
    const client = await connect(rotasImovel());
    const s = json(await client.callTool({ name: "consultar_situacao_imovel", arguments: { codigo: "AP003" } }));
    expect(s.erro).toMatch(/não encontrado/);
    expect(s.parecidos).toHaveLength(2);
  });

  it("uma parte com erro não derruba o resumo", async () => {
    const fetch = routeFetch([
      [/\/imoveis\?/, embrulhar([IMOVEL])],
      [/\/contratos\?/, embrulhar([])],
      [/\/imoveisdespesa\?/, embrulhar([])],
      [/\/vistorias\?/, embrulhar([])],
    ]);
    const client = await connect(fetch);
    const s = json(await client.callTool({ name: "consultar_situacao_imovel", arguments: { id: 183 } }));
    expect(s.imovel.id_imovel_imo).toBe("183");
    expect(s.manutencoes.erro).toMatch(/404/);
    expect(s.contratoAtivo).toBe("nenhum contrato ativo");
    expect(s.cobrancasPendentes).toEqual({ total: 0 });
    expect(s.ultimaVistoria).toBe("nenhuma vistoria encontrada");
  });

  it("exige código ou ID e rejeita código com caracteres estranhos", async () => {
    const fetch = rotasImovel();
    const client = await connect(fetch);
    expect((await client.callTool({ name: "consultar_situacao_imovel", arguments: {} })).isError).toBe(true);
    expect(
      (await client.callTool({ name: "consultar_situacao_imovel", arguments: { codigo: "AP0038&x=1" } })).isError,
    ).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("consultar_situacao_pessoa", () => {
  const PESSOA = {
    id_pessoa_pes: "35",
    id_sacado_sac: "40",
    st_nome_pes: "Proprietária Exemplo",
    st_cnpj_pes: CPF,
    st_celular_pes: "11900000000",
  };

  function rotasPessoa(pessoas: unknown[] = [PESSOA]) {
    return routeFetch([
      [/\/pessoas\?/, embrulhar(pessoas)],
      [/\/contratos\?.*INQUILINOS/, embrulhar([])],
      [
        /\/contratos\?.*PROPRIETARIOS/,
        embrulhar([
          { ...CONTRATO, proprietarios_beneficiarios: [{ id_pessoa_pes: "35" }] },
          { ...CONTRATO, id_contrato_con: "9", proprietarios_beneficiarios: [{ id_pessoa_pes: "1" }] },
        ]),
      ],
      [/\/imoveis\?/, embrulhar([IMOVEL])],
      [/\/cobrancas\?/, embrulhar(COBRANCAS)],
      [/\/imoveisdespesa\?/, embrulhar([...REPASSES, { id_proprietariocredito_imod: "999", vl_valor_imod: "1.00" }])],
    ]);
  }

  it("acha pelo CPF (só dígitos) sem devolver o CPF e junta contratos, imóveis, cobranças e repasses", async () => {
    const fetch = rotasPessoa();
    const client = await connect(fetch);
    const r = await client.callTool({ name: "consultar_situacao_pessoa", arguments: { cpfCnpj: "529.982.247-25" } });
    const s = json(r);
    expect(s.pessoa).toMatchObject({
      id_pessoa_pes: "35",
      st_celular_pes: "11900000000",
      link_erp: "https://api.exemplo.test/imobiliaria/pessoas/id/35",
    });
    expect(s.contratosComoInquilino).toEqual({ total: 0 });
    // O contrato de outra pessoa (caso a API ignore o filtro) fica de fora.
    expect(s.contratosComoProprietario.itens.map((c: { id_contrato_con: string }) => c.id_contrato_con)).toEqual([
      "348",
    ]);
    expect(s.imoveisComoProprietario.itens[0].st_identificador_imo).toBe("AP0038");
    expect(s.cobrancasPendentes.total).toBe(1);
    expect(s.repassesPendentes.total).toBe(1);
    expect(JSON.stringify(s)).not.toContain(CPF);

    const urls = fetch.mock.calls.map(([u]) => new URL(u));
    expect(urls.find((u) => u.pathname.endsWith("/pessoas"))!.searchParams.get("pesquisa")).toBe(CPF);
    expect(urls.find((u) => u.pathname.endsWith("/cobrancas"))!.searchParams.get("todasDoClienteComId")).toBe("40");
    expect(
      urls
        .find((u) => u.searchParams.get("PROPRIETARIOS") && u.pathname.endsWith("/contratos"))!
        .searchParams.get("comStatus"),
    ).toBe("ativos");
  });

  it("lista as candidatas quando o nome acha várias pessoas", async () => {
    const client = await connect(
      rotasPessoa([PESSOA, { ...PESSOA, id_pessoa_pes: "36", st_nome_pes: "Proprietária Exemplo Filha" }]),
    );
    const s = json(await client.callTool({ name: "consultar_situacao_pessoa", arguments: { nome: "Proprietária" } }));
    expect(s.erro).toMatch(/Mais de uma/);
    expect(s.candidatos).toHaveLength(2);
    expect(JSON.stringify(s)).not.toContain(CPF);
  });

  it("escolhe o nome exato entre vários e inclui encerrados quando pedido", async () => {
    const fetch = rotasPessoa([PESSOA, { ...PESSOA, id_pessoa_pes: "36", st_nome_pes: "Proprietária Exemplo Filha" }]);
    const client = await connect(fetch);
    const s = json(
      await client.callTool({
        name: "consultar_situacao_pessoa",
        arguments: { nome: "proprietária exemplo", incluirEncerrados: true },
      }),
    );
    expect(s.pessoa.id_pessoa_pes).toBe("35");
    const contratos = fetch.mock.calls.map(([u]) => new URL(u)).filter((u) => u.pathname.endsWith("/contratos"));
    expect(contratos.every((u) => u.searchParams.get("comStatus") === "todos")).toBe(true);
  });

  it("exige nome, CPF/CNPJ ou ID", async () => {
    const fetch = rotasPessoa();
    const client = await connect(fetch);
    expect((await client.callTool({ name: "consultar_situacao_pessoa", arguments: {} })).isError).toBe(true);
    expect((await client.callTool({ name: "consultar_situacao_pessoa", arguments: { cpfCnpj: "abc" } })).isError).toBe(
      true,
    );
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("auxiliares dos resumos", () => {
  it("só usam rotas da lista somente leitura", () => {
    for (const rota of ROTAS_RESUMOS) expect(READ_ONLY_PATHS).toContain(rota);
  });

  it("monta links do ERP só com IDs numéricos", () => {
    expect(linkErp("https://apps.exemplo.test/imobiliaria/api", "pessoas", "35")).toBe(
      "https://apps.exemplo.test/imobiliaria/pessoas/id/35",
    );
    expect(linkErp("https://apps.exemplo.test/imobiliaria/api/", "pessoas", "35/../x")).toBeUndefined();
  });

  it("ordena datas MM/DD/AAAA com ou sem hora", () => {
    expect(ordemData("12/11/2025 00:00:00")).toBeGreaterThan(ordemData("07/09/2020"));
    expect(ordemData(undefined)).toBe(0);
  });
});

vi.restoreAllMocks();
