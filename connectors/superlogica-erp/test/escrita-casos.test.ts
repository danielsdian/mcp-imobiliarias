// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/** Casos de borda da escrita no ERP: cliente HTTP, montagem dos corpos, auditoria e resumos. */

import type { ToolDefinition } from "@mcp-imobiliarias/core/tool.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SuperlogicaClient } from "../src/client.js";
import { type ErpConfig, loadErpConfig } from "../src/config.js";
import { Auditoria, resumirCorpo } from "../src/escrita/auditoria.js";
import { SuperlogicaEscritaClient } from "../src/escrita/cliente.js";
import { type EscritaConfig, loadEscritaConfig } from "../src/escrita/config.js";
import { decimalDaApi, erroNoCorpo, ferramentasEscrita, valoresAcimaDoTeto } from "../src/escrita/ferramentas.js";
import { fabricaErp, resumoErp } from "../src/server.js";
import { ERP_CONFIG } from "./fixtures.js";

const LEITURA = { appToken: "app-leitura", accessToken: "access-leitura" };
const CLIENTE = { baseUrl: "https://api.exemplo.test/imobiliaria/api", appToken: "a", accessToken: "b", timeoutMs: 50 };

afterEach(() => vi.restoreAllMocks());

function escritaCfg(extra: Record<string, string> = {}): EscritaConfig {
  return loadEscritaConfig(
    {
      SUPERLOGICA_ESCRITA: "1,financeiro",
      SUPERLOGICA_ESCRITA_FINANCEIRA: "1",
      SUPERLOGICA_ESCRITA_ACCESS_TOKEN: "access-escrita",
      ...extra,
    },
    LEITURA,
  );
}

/** Ferramentas de escrita com leitura (GET) e gravação simuladas. */
function montar(opts: { registros?: unknown[]; gravacao?: Response; auditoria?: Auditoria } = {}) {
  const fetch = vi.fn(async (_url: string, init?: RequestInit) => {
    if ((init?.method ?? "GET") === "GET") return Response.json({ status: "200", data: opts.registros ?? [] });
    return opts.gravacao ?? Response.json({ status: "200" });
  });
  const linhas: Array<Record<string, unknown>> = [];
  const config = escritaCfg();
  const tools = ferramentasEscrita({
    config,
    leitura: new SuperlogicaClient(ERP_CONFIG, fetch),
    escrita: new SuperlogicaEscritaClient({ ...CLIENTE, timeoutMs: 1000 }, fetch),
    auditoria: opts.auditoria ?? new Auditoria("teste", undefined, (l) => linhas.push(JSON.parse(l))),
  });
  const tool = (nome: string) => tools.find((t) => t.name === nome) as ToolDefinition;
  return { fetch, tool, linhas };
}

/** Gera a prévia e confirma com o idPrevia dela. */
async function gravar(t: ToolDefinition, args: Record<string, unknown>) {
  const previa = (await t.run(args)) as { idPrevia: string };
  return t.run({ ...args, confirmar: true, idPrevia: previa.idPrevia });
}

describe("SuperlogicaEscritaClient", () => {
  it("sem resposta no prazo, avisa que a gravação pode ter acontecido", async () => {
    const fetch = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_ok, falha) => init?.signal?.addEventListener("abort", () => falha(new Error("abort")))),
    );
    const c = new SuperlogicaEscritaClient(CLIENTE, fetch);
    await expect(c.enviar("POST", "/manutencoes", {})).rejects.toThrow(
      /não respondeu em 50 ms\. A gravação pode ou não ter acontecido/,
    );
  });

  it("falha de rede, HTTP de erro sem dica de token, corpo vazio e corpo que não é JSON", async () => {
    const rede = new SuperlogicaEscritaClient(CLIENTE, async () => {
      throw new Error("ECONNRESET");
    });
    await expect(rede.enviar("POST", "/manutencoes", {})).rejects.toThrow(
      "Falha de rede ao gravar na Superlógica: ECONNRESET",
    );

    const resposta = (r: Response) => new SuperlogicaEscritaClient(CLIENTE, async () => r);
    const erro = (await resposta(new Response("x".repeat(400), { status: 500 }))
      .enviar("POST", "/manutencoes", {})
      .catch((e: unknown) => e)) as { status?: number; message: string };
    expect(erro.status).toBe(500);
    expect(erro.message).toBe(`A Superlógica recusou a gravação: HTTP 500. Detalhe: ${"x".repeat(300)}`);

    await expect(resposta(new Response("  ", { status: 201 })).enviar("POST", "/manutencoes", {})).resolves.toEqual({
      status: 201,
    });
    await expect(resposta(new Response("<html>ok</html>")).enviar("POST", "/manutencoes", {})).resolves.toEqual({
      status: 200,
      resposta: "<html>ok</html>",
    });
  });
});

describe("configuração e resumo", () => {
  it("segredo próprio da prévia é usado como está", () => {
    const segredo = "s".repeat(32);
    expect(escritaCfg({ SUPERLOGICA_ESCRITA_SEGREDO: segredo }).segredoPrevia.toString("utf8")).toBe(segredo);
  });

  it("resumo sem avisos quando a escrita tem token e arquivo de auditoria próprios", () => {
    const config: ErpConfig = {
      ...ERP_CONFIG,
      escrita: escritaCfg({ SUPERLOGICA_AUDITORIA_ARQUIVO: "/var/log/auditoria.jsonl" }),
    };
    expect(resumoErp(config)).toMatch(/^ESCRITA LIGADA: [a-z_, ]+\.$/);
  });

  it("fabricaErp sem configuração de escrita cria servidores só de leitura", async () => {
    const criar = fabricaErp({ ...ERP_CONFIG, escrita: undefined });
    expect(criar()).toBeTruthy();
  });

  it("leitura do Financeiro recusa rota fora da lista", async () => {
    const c = new SuperlogicaClient(ERP_CONFIG, vi.fn());
    await expect(c.getFinanceiro("/inventada" as never)).rejects.toThrow("Rota não permitida: /inventada");
  });

  it("ferramentasEscrita sem operações ligadas não cria nada", () => {
    const config = loadErpConfig({ SUPERLOGICA_APP_TOKEN: "a", SUPERLOGICA_ACCESS_TOKEN: "b" }).escrita!;
    const c = new SuperlogicaClient(ERP_CONFIG, vi.fn());
    expect(ferramentasEscrita({ config, leitura: c, escrita: new SuperlogicaEscritaClient(CLIENTE) })).toEqual([]);
  });

  it("ferramentasEscrita cria auditoria e prévias próprias quando não recebe", async () => {
    const escrita = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    const config = escritaCfg();
    const c = new SuperlogicaClient(ERP_CONFIG, vi.fn());
    const tools = ferramentasEscrita({ config, leitura: c, escrita: new SuperlogicaEscritaClient(CLIENTE) });
    const t = tools.find((x) => x.name === "adicionar_item_vistoria")!;
    const previa = (await t.run({ campos: { ID_VISTORIA_VIS: 1 } })) as { previa: boolean };
    expect(previa.previa).toBe(true);
    expect(escrita).toHaveBeenCalledWith(expect.stringContaining('"evento":"previa"'));
  });
});

describe("resumo do corpo para a auditoria", () => {
  it("resume textos dentro de listas e mantém itens simples", () => {
    const r = resumirCorpo({ ITENS: [{ ST_NOME: "abc", N: 1 }, 5 as never] } as never);
    expect(r.ITENS).toEqual([{ ST_NOME: { tamanho: 3, sha256: expect.any(String) }, N: 1 }, 5]);
  });
});

describe("valores e erros no corpo", () => {
  it("valoresAcimaDoTeto lê vírgula decimal, listas e ignora texto que não é número", () => {
    expect(
      valoresAcimaDoTeto({ VALOR: "1.500,50", ITENS: [{ VL_X: 2000, ST_Y: "9999" }], VL_Z: "abc", VL_W: 10 }, 1000),
    ).toEqual(["VALOR=1.500,50", "VL_X=2000"]);
  });

  it("erroNoCorpo acha status de erro na lista e aceita status sem mensagem", () => {
    expect(erroNoCorpo(null)).toBeUndefined();
    expect(erroNoCorpo({ status: "500" })).toBe("status 500");
    expect(erroNoCorpo({ data: [null, 3, { status: "422", msg: "inválido" }] })).toBe("status 422: inválido");
    expect(erroNoCorpo({ status: "200", data: [{ status: "201" }] })).toBeUndefined();
  });
});

describe("montagem dos corpos", () => {
  it("atualizar_manutencao acrescenta à descrição vazia sem linha em branco", async () => {
    const { tool } = montar({ registros: [{ id_manutencao_man: "65", fl_prioridade_man: "1" }] });
    const r = (await tool("atualizar_manutencao").run({
      idManutencao: 65,
      acrescentarDescricao: "Primeira anotação.",
    })) as { enviaria: Record<string, unknown>; valoresAtuais: Record<string, unknown> };
    expect(r.enviaria.ST_DESCRICAO_MAN).toBe("Primeira anotação.");
    expect(r.valoresAtuais).toEqual({ ST_DESCRICAO_MAN: "" });
  });

  it("booleanos viram 0/1 e datas em listas viram MM/DD/AAAA", async () => {
    const { tool } = montar();
    const r = (await tool("adicionar_item_vistoria").run({
      campos: { ID_VISTORIA_VIS: 1, FL_A: true, FL_B: false, ITENS: [{ DT_ITEM: "14/12/2026", FL_C: false }] },
    })) as { enviaria: Record<string, unknown> };
    expect(r.enviaria).toEqual({
      ID_VISTORIA_VIS: 1,
      FL_A: 1,
      FL_B: 0,
      ITENS: [{ DT_ITEM: "12/14/2026", FL_C: 0 }],
    });
  });

  it("valores em formato brasileiro viram decimal com ponto (padrão da API)", async () => {
    const { tool } = montar();
    const r = (await tool("adicionar_item_vistoria").run({
      campos: { ID_VISTORIA_VIS: 1, VL_ITEM: "1.850,00", ITENS: [{ VL_X: "12,5", VALOR: "99.90", ST_Y: "1,5" }] },
    })) as { enviaria: Record<string, unknown> };
    expect(r.enviaria).toEqual({
      ID_VISTORIA_VIS: 1,
      VL_ITEM: "1850.00",
      ITENS: [{ VL_X: "12.5", VALOR: "99.90", ST_Y: "1,5" }],
    });
  });

  it("decimalDaApi só converte o que é claramente formato brasileiro", () => {
    expect(decimalDaApi("1.234.567,89")).toBe("1234567.89");
    expect(decimalDaApi("-871,20")).toBe("-871.20");
    expect(decimalDaApi("1850.00")).toBe("1850.00");
    expect(decimalDaApi("1.850")).toBe("1.850");
    expect(decimalDaApi("abc")).toBe("abc");
  });

  it("mesclar exige o ID numérico e um registro que exista", async () => {
    const { tool } = montar({ registros: [{ id_vistoria_vis: "13" }] });
    const t = tool("atualizar_vistoria");
    await expect(t.run({ campos: { ST_OBSERVACAO_VIS: "x" } })).rejects.toThrow(
      "Informe ID_VISTORIA_VIS (número) em campos.",
    );
    await expect(t.run({ campos: { ID_VISTORIA_VIS: "12a" } })).rejects.toThrow("Informe ID_VISTORIA_VIS (número)");
    await expect(t.run({ campos: { ID_VISTORIA_VIS: 12, ST_OBSERVACAO_VIS: "x" } })).rejects.toThrow(
      "Registro 12 não encontrado em /vistorias.",
    );
  });

  it("mesclar ignora valores atuais vazios ou compostos e recusa quando nada muda", async () => {
    const { tool } = montar({
      registros: [
        {
          id_vistoria_vis: 12,
          dt_vistoria_vis: "01/15/2026",
          fl_status_vis: null,
          st_observacao_vis: "",
          id_vistoriador_vis: { id: 3 },
        },
      ],
    });
    const t = tool("atualizar_vistoria");
    const r = (await t.run({ campos: { ID_VISTORIA_VIS: 12, FL_STATUS_VIS: 2 } })) as {
      enviaria: Record<string, unknown>;
      valoresAtuais: Record<string, unknown>;
    };
    expect(r.enviaria).toEqual({ ID_VISTORIA_VIS: 12, DT_VISTORIA_VIS: "01/15/2026", FL_STATUS_VIS: 2 });
    expect(r.valoresAtuais).toEqual({ FL_STATUS_VIS: "" });
    await expect(t.run({ campos: { ID_VISTORIA_VIS: 12, DT_VISTORIA_VIS: "2026-01-15" } })).rejects.toThrow(
      "Os valores pedidos já são os atuais",
    );
  });

  it("mesclar trata lista como mudança mesmo quando já existe", async () => {
    const { tool } = montar({
      registros: [
        {
          id_imovel_imo: "7",
          st_tipo_imo: "Casa",
          st_cep_imo: "13280-000",
          st_endereco_imo: "Rua A, 1",
          st_bairro_imo: "Centro",
          st_cidade_imo: "Cidade",
          proprietarios_beneficiarios: [{ id: 1 }],
        },
      ],
    });
    const r = (await tool("atualizar_imovel").run({
      campos: { ID_IMOVEL_IMO: 7, PROPRIETARIOS_BENEFICIARIOS: [{ ID_PESSOA_PES: 1 }] },
    })) as { valoresAtuais: Record<string, unknown> };
    expect(r.valoresAtuais).toEqual({ PROPRIETARIOS_BENEFICIARIOS: "" });
  });
});

describe("gravação e auditoria", () => {
  it("erro HTTP na gravação fica na auditoria como falha, com o status", async () => {
    const { tool, linhas } = montar({ gravacao: new Response("indisponível", { status: 503 }) });
    await expect(gravar(tool("adicionar_item_vistoria"), { campos: { ID_VISTORIA_VIS: 1 } })).rejects.toThrow(
      "HTTP 503",
    );
    expect(linhas.map((l) => l.evento)).toEqual(["previa", "tentativa", "falha"]);
    expect(linhas[2]).toMatchObject({ statusHttp: 503, motivo: "erro HTTP ou de rede" });
  });

  it("falha do arquivo de auditoria depois da resposta não esconde o resultado", async () => {
    const stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    const auditoria = new Auditoria("teste", undefined, (l) => {
      if (l.includes('"evento":"sucesso"')) throw new Error("disco cheio");
    });
    const { tool } = montar({ auditoria });
    await expect(gravar(tool("adicionar_item_vistoria"), { campos: { ID_VISTORIA_VIS: 1 } })).resolves.toMatchObject({
      gravado: true,
    });
    expect(stderr).toHaveBeenCalledWith("[auditoria] falha ao gravar o arquivo de auditoria: disco cheio\n");
  });
});
