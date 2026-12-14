// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { describe, expect, it, vi } from "vitest";
import { type ErpConfig, loadErpConfig } from "../src/config.js";
import { Auditoria, resumirCorpo } from "../src/escrita/auditoria.js";
import { CATALOGO } from "../src/escrita/catalogo.js";
import { ROTAS_ESCRITA, SuperlogicaEscritaClient } from "../src/escrita/cliente.js";
import {
  type EscritaConfig,
  loadEscritaConfig,
  OPERACOES_ESCRITA,
  OPERACOES_FINANCEIRAS,
} from "../src/escrita/config.js";
import { erroNoCorpo, FERRAMENTAS_ESCRITA, valoresAcimaDoTeto } from "../src/escrita/ferramentas.js";
import { hashCorpo, jsonCanonico, Previas } from "../src/escrita/previa.js";
import { createErpServer, fabricaErp, resumoErp } from "../src/server.js";
import { SUPERLOGICA_TOOLS } from "../src/tools.js";
import { ERP_CONFIG } from "./fixtures.js";

const LEITURA = { appToken: "app-leitura", accessToken: "access-leitura" };
const ENV = { SUPERLOGICA_APP_TOKEN: "app-leitura", SUPERLOGICA_ACCESS_TOKEN: "access-leitura" };

function escritaCfg(extra: Record<string, string> = {}): EscritaConfig {
  return loadEscritaConfig(
    { SUPERLOGICA_ESCRITA: "1", SUPERLOGICA_ESCRITA_ACCESS_TOKEN: "access-escrita", ...extra },
    LEITURA,
  );
}

/** fetch simulado: GET devolve a manutenção atual; POST/PUT devolvem a resposta de gravação. */
function apiFetch(opts: { atual?: Record<string, unknown>; gravacao?: unknown; statusGravacao?: number } = {}) {
  return vi.fn(async (_url: string, init?: RequestInit) => {
    if ((init?.method ?? "GET") === "GET") {
      return new Response(JSON.stringify({ status: "200", data: opts.atual ? [opts.atual] : [] }), { status: 200 });
    }
    return new Response(JSON.stringify(opts.gravacao ?? { status: "200", msg: "ok", data: [{ status: "200" }] }), {
      status: opts.statusGravacao ?? 200,
    });
  });
}

function auditoriaEmMemoria() {
  const linhas: Array<Record<string, unknown>> = [];
  const auditoria = new Auditoria("teste", undefined, (l) => linhas.push(JSON.parse(l)));
  return { auditoria, linhas };
}

async function connect(fetch: ReturnType<typeof apiFetch>, config: ErpConfig, auditoria?: Auditoria) {
  const server = createErpServer(config, fetch, { escrita: { auditoria } });
  const client = new Client({ name: "teste", version: "0.0.0" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  return client;
}

function json(result: Awaited<ReturnType<Client["callTool"]>>): Record<string, unknown> {
  return JSON.parse((result.content as Array<{ text: string }>)[0].text);
}
function text(result: Awaited<ReturnType<Client["callTool"]>>): string {
  return (result.content as Array<{ text: string }>)[0].text;
}

const MANUTENCAO = {
  id_manutencao_man: "65",
  id_contrato_con: "51",
  id_imovel_imo: "128",
  id_proprietario_imo: "87",
  id_locatario_imo: "243",
  st_descricao_man: "Vazamento no banheiro.",
  st_identificador_man: "AP0001/2",
  fl_solicitante_man: "1",
  fl_prioridade_man: "2",
  fl_situacao_man: "1",
  fl_categoria_man: "13",
  dt_criacao_man: "09/11/2026",
  st_categoria: "Infiltração",
};

describe("configuração da escrita", () => {
  it("fica desligada por padrão e o servidor não registra nenhuma ferramenta de escrita", async () => {
    const cfg = loadErpConfig(ENV);
    expect(cfg.escrita?.operacoes).toEqual([]);
    expect(resumoErp(cfg)).toBe("Somente leitura.");
    const client = await connect(apiFetch(), cfg);
    const { tools } = await client.listTools();
    expect(tools.length).toBeGreaterThanOrEqual(SUPERLOGICA_TOOLS.length);
    for (const t of tools) expect(t.annotations?.readOnlyHint, t.name).toBe(true);
    for (const nome of FERRAMENTAS_ESCRITA) expect(tools.map((t) => t.name)).not.toContain(nome);
  });

  it("valores 0/false/vazio mantêm desligada", () => {
    for (const v of ["", "0", "false", "não", "off"]) {
      expect(loadEscritaConfig({ SUPERLOGICA_ESCRITA: v }, LEITURA).operacoes).toEqual([]);
    }
  });

  it("1 liga todas as que não mexem com dinheiro; uma lista liga só as citadas; nome desconhecido é erro", () => {
    const todas = escritaCfg().operacoes;
    expect(todas).toEqual(OPERACOES_ESCRITA.filter((n) => !OPERACOES_FINANCEIRAS.includes(n)));
    expect(todas).toContain("cadastrar_vistoria");
    expect(todas).not.toContain("liquidar_despesa_contrato");
    expect(loadEscritaConfig({ SUPERLOGICA_ESCRITA: "cadastrar_manutencao" }, LEITURA).operacoes).toEqual([
      "cadastrar_manutencao",
    ]);
    expect(() => loadEscritaConfig({ SUPERLOGICA_ESCRITA: "liquidar_despesa" }, LEITURA)).toThrow(
      "operação desconhecida",
    );
  });

  it("usa o token próprio de escrita; sem ele, reaproveita o de leitura e avisa", () => {
    const proprio = escritaCfg();
    expect(proprio.accessToken).toBe("access-escrita");
    expect(proprio.tokenCompartilhado).toBe(false);
    const compartilhado = loadEscritaConfig({ SUPERLOGICA_ESCRITA: "1" }, LEITURA);
    expect(compartilhado.accessToken).toBe("access-leitura");
    expect(compartilhado.tokenCompartilhado).toBe(true);
    expect(resumoErp({ ...ERP_CONFIG, escrita: compartilhado })).toContain("MESMO token");
  });

  it("valida o segredo das prévias e a validade", () => {
    expect(() => escritaCfg({ SUPERLOGICA_ESCRITA_SEGREDO: "curto" })).toThrow("32 caracteres");
    expect(() => escritaCfg({ SUPERLOGICA_ESCRITA_VALIDADE_MIN: "120" })).toThrow("1 a 60");
    expect(escritaCfg({ SUPERLOGICA_ESCRITA_VALIDADE_MIN: "5" }).validadePreviaMs).toBe(300_000);
  });
});

describe("cliente de escrita", () => {
  it("só tem as rotas declaradas, sem DELETE, e cada uma com uma única operação", () => {
    for (const r of ROTAS_ESCRITA) expect(["POST", "PUT"]).toContain(r.metodo);
    const pares = ROTAS_ESCRITA.map((r) => `${r.metodo} ${r.rota}`);
    expect(new Set(pares).size).toBe(pares.length);
    expect(pares).toEqual(
      expect.arrayContaining([
        "POST /contratos/historico",
        "POST /manutencoes",
        "PUT /manutencoes",
        "POST /despesas/liquidar",
      ]),
    );
    expect(pares.some((p) => /importar/.test(p))).toBe(false);
  });

  it("toda rota que mexe com dinheiro é financeira no catálogo", () => {
    for (const op of CATALOGO) {
      if (/despesa|liquidar|reajust|estornar|pagar|encargo|orcamento|aprovar|contratos$/.test(op.rota)) {
        expect(op.risco, op.name).toBe("financeiro");
      }
    }
    expect(new Set(FERRAMENTAS_ESCRITA).size).toBe(FERRAMENTAS_ESCRITA.length);
  });

  it("recusa combinações fora da lista sem chamar a rede", async () => {
    const fetch = apiFetch();
    const cli = new SuperlogicaEscritaClient(
      { baseUrl: "https://x.test", appToken: "a", accessToken: "b", timeoutMs: 1000 },
      fetch,
    );
    await expect(cli.enviar("PUT", "/contratos/reajustar", {})).rejects.toThrow("Escrita não permitida");
    await expect(cli.enviar("POST", "/imoveis/importarencargos", {})).rejects.toThrow("Escrita não permitida");
    await expect(cli.enviar("DELETE" as never, "/manutencoes", {})).rejects.toThrow("Escrita não permitida");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("envia JSON com os tokens de escrita e não segue redirecionamentos", async () => {
    const fetch = apiFetch();
    const cli = new SuperlogicaEscritaClient(
      { baseUrl: "https://x.test/api", appToken: "a", accessToken: "b", timeoutMs: 1000 },
      fetch,
    );
    await cli.enviar("POST", "/manutencoes", { ID_CONTRATO_CON: "1" });
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("https://x.test/api/manutencoes");
    expect(init?.method).toBe("POST");
    expect(init?.redirect).toBe("error");
    expect(init?.headers).toMatchObject({ "Content-Type": "application/json", app_token: "a", access_token: "b" });
    expect(JSON.parse(init?.body as string)).toEqual({ ID_CONTRATO_CON: "1" });
  });

  it("erros não vazam tokens", async () => {
    const fetch = apiFetch({ statusGravacao: 403, gravacao: { msg: "sem permissão" } });
    const cli = new SuperlogicaEscritaClient(
      { baseUrl: "https://x.test", appToken: "app-secreto", accessToken: "acc-secreto", timeoutMs: 1000 },
      fetch,
    );
    const err = (await cli.enviar("POST", "/manutencoes", {}).catch((e: unknown) => e)) as Error;
    expect(err.message).toContain("HTTP 403");
    expect(err.message).not.toContain("secreto");
  });
});

describe("prévias assinadas", () => {
  const segredo = Buffer.alloc(32, 7);

  it("o mesmo corpo em outra ordem gera o mesmo hash", () => {
    expect(jsonCanonico({ b: 1, a: [2, { d: 3, c: 4 }] })).toBe('{"a":[2,{"c":4,"d":3}],"b":1}');
    expect(hashCorpo({ a: 1, b: 2 })).toBe(hashCorpo({ b: 2, a: 1 }));
  });

  it("aceita uma vez, recusa reutilização, corpo diferente, outra ferramenta e id forjado", () => {
    const p = new Previas(segredo, 60_000);
    const { idPrevia } = p.emitir("cadastrar_manutencao", { A: 1 });
    expect(() => p.consumir("cadastrar_manutencao", { A: 2 }, idPrevia)).toThrow("não corresponde");
    expect(() => p.consumir("atualizar_manutencao", { A: 1 }, idPrevia)).toThrow("não corresponde");
    expect(() => p.consumir("cadastrar_manutencao", { A: 1 }, "123.abc")).toThrow("inválido");
    p.consumir("cadastrar_manutencao", { A: 1 }, idPrevia);
    expect(() => p.consumir("cadastrar_manutencao", { A: 1 }, idPrevia)).toThrow("já foi usada");
  });

  it("expira", () => {
    let agora = 1_800_000_000_000;
    const p = new Previas(segredo, 60_000, () => agora);
    const { idPrevia } = p.emitir("x", {});
    agora += 60_001;
    expect(() => p.consumir("x", {}, idPrevia)).toThrow("expirou");
  });

  it("um id assinado por outro processo (outro segredo) não vale; com o mesmo segredo, vale", () => {
    const { idPrevia } = new Previas(segredo, 60_000).emitir("x", {});
    expect(() => new Previas(Buffer.alloc(32, 8), 60_000).consumir("x", {}, idPrevia)).toThrow("não corresponde");
    expect(() => new Previas(segredo, 60_000).consumir("x", {}, idPrevia)).not.toThrow();
  });
});

describe("auditoria", () => {
  it("textos livres viram tamanho e hash, documentos são mascarados", () => {
    const r = resumirCorpo({ ID_CONTRATO_CON: "5", ST_TEXTO_HCO: "Inquilino Fulano ligou", ST_CPF_PES: "52998224725" });
    expect(r.ID_CONTRATO_CON).toBe("5");
    expect(r.ST_TEXTO_HCO).toMatchObject({ tamanho: 22 });
    expect(JSON.stringify(r)).not.toContain("Fulano");
    expect(JSON.stringify(r)).not.toContain("52998224725");
  });

  it("grava no arquivo quando configurado", () => {
    const anexar = vi.fn();
    new Auditoria("op", "/tmp/aud.jsonl", () => {}, anexar).registrar({
      evento: "previa",
      ferramenta: "f",
      metodo: "POST",
      rota: "/r",
    });
    expect(anexar).toHaveBeenCalledWith("/tmp/aud.jsonl", expect.stringContaining('"operador":"op"'));
  });
});

describe("ferramentas de escrita no servidor", () => {
  const config = (extra: Record<string, string> = {}): ErpConfig => ({ ...ERP_CONFIG, escrita: escritaCfg(extra) });

  it("registra as ferramentas de escrita com as anotações certas", async () => {
    const client = await connect(apiFetch(), config());
    const { tools } = await client.listTools();
    const porNome = Object.fromEntries(tools.map((t) => [t.name, t.annotations]));
    expect(Object.keys(porNome)).toEqual(
      expect.arrayContaining(FERRAMENTAS_ESCRITA.filter((n) => !OPERACOES_FINANCEIRAS.includes(n))),
    );
    expect(porNome.inativar_imovel).toMatchObject({ readOnlyHint: false, destructiveHint: true });
    expect(porNome.liquidar_despesa_contrato).toBeUndefined();
    expect(porNome.adicionar_historico_contrato).toMatchObject({
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
    });
    expect(porNome.cadastrar_manutencao).toMatchObject({
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
    });
    expect(porNome.atualizar_manutencao).toMatchObject({
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
    });
    expect(porNome.listar_contratos).toMatchObject({ readOnlyHint: true, destructiveHint: false });
  });

  it("liga só as operações listadas", async () => {
    const client = await connect(apiFetch(), config({ SUPERLOGICA_ESCRITA: "adicionar_historico_contrato" }));
    const nomes = (await client.listTools()).tools.map((t) => t.name);
    expect(nomes).toContain("adicionar_historico_contrato");
    expect(nomes).not.toContain("cadastrar_manutencao");
  });

  it("primeira chamada só devolve a prévia: nada é enviado", async () => {
    const fetch = apiFetch();
    const { auditoria, linhas } = auditoriaEmMemoria();
    const client = await connect(fetch, config(), auditoria);
    const r = json(
      await client.callTool({
        name: "adicionar_historico_contrato",
        arguments: { idContrato: 51, texto: "Inquilino avisou da saída." },
      }),
    );
    expect(r).toMatchObject({ previa: true, gravado: false, operacao: "POST /contratos/historico" });
    expect(r.enviaria).toEqual({ ID_CONTRATO_CON: 51, ST_TEXTO_HCO: "Inquilino avisou da saída." });
    expect(typeof r.idPrevia).toBe("string");
    expect(fetch).not.toHaveBeenCalled();
    expect(linhas).toHaveLength(1);
    expect(linhas[0]).toMatchObject({
      evento: "previa",
      ferramenta: "adicionar_historico_contrato",
      operador: "teste",
    });
    expect(JSON.stringify(linhas)).not.toContain("avisou");
  });

  it("grava com confirmar=true e o idPrevia, uma única vez", async () => {
    const fetch = apiFetch();
    const { auditoria, linhas } = auditoriaEmMemoria();
    const client = await connect(fetch, config(), auditoria);
    const args = { idContrato: 51, descricao: "Torneira pingando na cozinha.", prioridade: 2 };
    const previa = json(await client.callTool({ name: "cadastrar_manutencao", arguments: args }));
    expect(previa.enviaria).toEqual({
      ID_CONTRATO_CON: "51",
      ST_DESCRICAO_MAN: "Torneira pingando na cozinha.",
      FL_SOLICITANTE_MAN: 1,
      FL_PRIORIDADE_MAN: "2",
    });

    const ok = await client.callTool({
      name: "cadastrar_manutencao",
      arguments: { ...args, confirmar: true, idPrevia: previa.idPrevia },
    });
    expect(ok.isError).toBeFalsy();
    expect(json(ok)).toMatchObject({ gravado: true, operacao: "POST /manutencoes" });
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("https://api.exemplo.test/imobiliaria/api/manutencoes");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(init?.body as string)).toEqual(previa.enviaria);
    expect(init?.headers).toMatchObject({ access_token: "access-escrita" });
    expect(linhas.map((l) => l.evento)).toEqual(["previa", "tentativa", "sucesso"]);

    const repetida = await client.callTool({
      name: "cadastrar_manutencao",
      arguments: { ...args, confirmar: true, idPrevia: previa.idPrevia },
    });
    expect(repetida.isError).toBe(true);
    expect(text(repetida)).toContain("já foi usada");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("recusa confirmar sem prévia, com argumentos diferentes ou com id inventado", async () => {
    const fetch = apiFetch();
    const { auditoria, linhas } = auditoriaEmMemoria();
    const client = await connect(fetch, config(), auditoria);
    const sem = await client.callTool({
      name: "adicionar_historico_contrato",
      arguments: { idContrato: 1, texto: "abc", confirmar: true },
    });
    expect(sem.isError).toBe(true);
    expect(text(sem)).toContain("exige o idPrevia");

    const previa = json(
      await client.callTool({ name: "adicionar_historico_contrato", arguments: { idContrato: 1, texto: "texto A" } }),
    );
    const trocado = await client.callTool({
      name: "adicionar_historico_contrato",
      arguments: { idContrato: 1, texto: "texto B", confirmar: true, idPrevia: previa.idPrevia },
    });
    expect(trocado.isError).toBe(true);
    expect(text(trocado)).toContain("não corresponde");

    const forjado = await client.callTool({
      name: "adicionar_historico_contrato",
      arguments: {
        idContrato: 1,
        texto: "texto A",
        confirmar: true,
        idPrevia: "9999999999999.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      },
    });
    expect(forjado.isError).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
    expect(linhas.filter((l) => l.evento === "recusada")).toHaveLength(3);
  });

  it("atualizar_manutencao envia o chamado inteiro com só a mudança e mostra antes e depois", async () => {
    const fetch = apiFetch({ atual: MANUTENCAO });
    const client = await connect(fetch, config());
    const args = { idManutencao: 65, situacao: 6, acrescentarDescricao: "Encanador resolveu em 12/12." };
    const previa = json(await client.callTool({ name: "atualizar_manutencao", arguments: args }));
    expect(previa.valoresAtuais).toEqual({ ST_DESCRICAO_MAN: "Vazamento no banheiro.", FL_SITUACAO_MAN: 1 });
    expect(previa.enviaria).toMatchObject({
      ID_MANUTENCAO_MAN: 65,
      ID_CONTRATO_CON: "51",
      FL_SOLICITANTE_MAN: 1,
      FL_PRIORIDADE_MAN: "2",
      FL_SITUACAO_MAN: 6,
      FL_CATEGORIA_MAN: "13",
      DT_CRIACAO_MAN: "09/11/2026",
      ST_DESCRICAO_MAN: "Vazamento no banheiro.\nEncanador resolveu em 12/12.",
    });
    expect(previa.enviaria).not.toHaveProperty("st_categoria");
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][1]?.method).toBe("GET");

    await client.callTool({
      name: "atualizar_manutencao",
      arguments: { ...args, confirmar: true, idPrevia: previa.idPrevia },
    });
    const put = fetch.mock.calls[2];
    expect(put[1]?.method).toBe("PUT");
    expect(JSON.parse(put[1]?.body as string)).toEqual(previa.enviaria);
  });

  it("atualizar_manutencao recusa se o chamado mudou no ERP depois da prévia", async () => {
    const atual = { ...MANUTENCAO };
    const fetch = vi.fn(
      async (_url: string, init?: RequestInit) =>
        new Response(JSON.stringify(init?.method === "GET" ? { data: [atual] } : { status: "200" }), { status: 200 }),
    );
    const client = await connect(fetch as never, config());
    const args = { idManutencao: 65, prioridade: 3 };
    const previa = json(await client.callTool({ name: "atualizar_manutencao", arguments: args }));
    atual.st_descricao_man = "Alguém editou pelo ERP.";
    const r = await client.callTool({
      name: "atualizar_manutencao",
      arguments: { ...args, confirmar: true, idPrevia: previa.idPrevia },
    });
    expect(r.isError).toBe(true);
    expect(text(r)).toContain("registro foi alterado");
    expect(fetch.mock.calls.every(([, init]) => init?.method === "GET")).toBe(true);
  });

  it("atualizar_manutencao exige uma mudança real e um chamado existente", async () => {
    const client = await connect(apiFetch({ atual: MANUTENCAO }), config());
    const nada = await client.callTool({ name: "atualizar_manutencao", arguments: { idManutencao: 65 } });
    expect(text(nada)).toContain("Nada para atualizar");
    const igual = await client.callTool({
      name: "atualizar_manutencao",
      arguments: { idManutencao: 65, prioridade: 2 },
    });
    expect(text(igual)).toContain("já são os atuais");
    const dois = await client.callTool({
      name: "atualizar_manutencao",
      arguments: { idManutencao: 65, descricao: "abc", acrescentarDescricao: "def" },
    });
    expect(text(dois)).toContain("não os dois");
    const inexistente = await client.callTool({
      name: "atualizar_manutencao",
      arguments: { idManutencao: 999, prioridade: 1 },
    });
    expect(text(inexistente)).toContain("não encontrada");
  });

  it("valida entradas antes de qualquer chamada", async () => {
    const fetch = apiFetch();
    const client = await connect(fetch, config());
    for (const args of [
      { idContrato: 1, texto: "" },
      { idContrato: -1, texto: "abc" },
      { idContrato: 1, texto: "x".repeat(2001) },
    ]) {
      expect((await client.callTool({ name: "adicionar_historico_contrato", arguments: args })).isError).toBe(true);
    }
    expect(
      (
        await client.callTool({
          name: "cadastrar_manutencao",
          arguments: { idContrato: 1, descricao: "abc", previsaoEntrega: "amanhã" },
        })
      ).isError,
    ).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("converte datas para MM/DD/AAAA", async () => {
    const client = await connect(apiFetch(), config());
    const r = json(
      await client.callTool({
        name: "cadastrar_manutencao",
        arguments: { idContrato: 1, descricao: "abc", previsaoEntrega: "20/12/2026", horaPrevisaoEntrega: "14:30" },
      }),
    );
    expect(r.enviaria).toMatchObject({ DT_PREVISAOENTREGA_MAN: "12/20/2026", DT_HORAPREVISAOENTREGA_MAN: "14:30" });
  });

  it("status de erro no corpo (com HTTP 200) vira erro e é auditado como falha", async () => {
    const fetch = apiFetch({ gravacao: { status: "500", msg: "Contrato inválido" } });
    const { auditoria, linhas } = auditoriaEmMemoria();
    const client = await connect(fetch, config(), auditoria);
    const args = { idContrato: 1, texto: "abc" };
    const previa = json(await client.callTool({ name: "adicionar_historico_contrato", arguments: args }));
    const r = await client.callTool({
      name: "adicionar_historico_contrato",
      arguments: { ...args, confirmar: true, idPrevia: previa.idPrevia },
    });
    expect(r.isError).toBe(true);
    expect(text(r)).toContain("não aceitou");
    expect(linhas.at(-1)).toMatchObject({ evento: "falha" });
    expect(erroNoCorpo({ status: "200", data: [{ status: "200" }] })).toBeUndefined();
    expect(erroNoCorpo([{ status: 422, msg: "x" }])).toBe("status 422: x");
  });

  it("se a auditoria em arquivo falhar, nada é enviado", async () => {
    const fetch = apiFetch();
    const quebrada = new Auditoria(
      "op",
      "/sem/permissao.jsonl",
      () => {},
      (_a, l) => {
        if (l.includes('"tentativa"')) throw new Error("EACCES");
      },
    );
    const client = await connect(fetch, config(), quebrada);
    const args = { idContrato: 1, texto: "abc" };
    const previa = json(await client.callTool({ name: "adicionar_historico_contrato", arguments: args }));
    const r = await client.callTool({
      name: "adicionar_historico_contrato",
      arguments: { ...args, confirmar: true, idPrevia: previa.idPrevia },
    });
    expect(r.isError).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("a resposta da prévia passa pela máscara LGPD", async () => {
    const client = await connect(apiFetch(), config());
    const r = text(
      await client.callTool({
        name: "adicionar_historico_contrato",
        arguments: { idContrato: 1, texto: "CPF 529.982.247-25 citado" },
      }),
    );
    expect(r).toContain("***.982.247-**");
    expect(r).not.toContain("529.982.247-25");
  });
});

describe("operações do catálogo", () => {
  const FIN = { SUPERLOGICA_ESCRITA_FINANCEIRA: "1" };
  const config = (extra: Record<string, string> = {}): ErpConfig => ({ ...ERP_CONFIG, escrita: escritaCfg(extra) });

  it("financeiras exigem o nome na lista e SUPERLOGICA_ESCRITA_FINANCEIRA=1", () => {
    expect(() => loadEscritaConfig({ SUPERLOGICA_ESCRITA: "liquidar_despesa_contrato" }, LEITURA)).toThrow(
      "SUPERLOGICA_ESCRITA_FINANCEIRA=1",
    );
    expect(loadEscritaConfig({ SUPERLOGICA_ESCRITA: "liquidar_despesa_contrato", ...FIN }, LEITURA).operacoes).toEqual([
      "liquidar_despesa_contrato",
    ]);
    const tudo = loadEscritaConfig({ SUPERLOGICA_ESCRITA: "1,financeiro", ...FIN }, LEITURA).operacoes;
    expect(tudo).toHaveLength(OPERACOES_ESCRITA.length);
    // Só a liberação financeira, sem listar, não liga nada de dinheiro.
    expect(loadEscritaConfig({ SUPERLOGICA_ESCRITA: "1", ...FIN }, LEITURA).operacoes).not.toContain(
      "liquidar_despesa_contrato",
    );
  });

  it("valida o teto de valor", () => {
    expect(() => escritaCfg({ SUPERLOGICA_ESCRITA_VALOR_MAXIMO: "-1" })).toThrow("valor positivo");
    expect(escritaCfg().valorMaximo).toBe(5000);
    expect(
      valoresAcimaDoTeto({ VALOR: 6000, VL_X: "871,20", DESPESAS_PARCELA: [{ VL_VALOR_IMOD: "1.234,56" }] }, 1000),
    ).toEqual(["VALOR=6000", "VL_VALOR_IMOD=1.234,56"]);
  });

  it("rota sem corpo documentado: aceita campos no padrão, converte datas e mostra a prévia", async () => {
    const fetch = apiFetch();
    const client = await connect(fetch, config());
    const r = json(
      await client.callTool({
        name: "atualizar_historico_manutencao",
        arguments: {
          campos: {
            ID_MANUTENCAO_MAN: 65,
            ST_DESCRICAO_MHIS: "Fornecedor agendado",
            DT_DATA_MHIS: "20/12/2026",
            FL_X: true,
          },
        },
      }),
    );
    expect(r).toMatchObject({ previa: true, operacao: "PUT /manutencoes/historico" });
    expect(r.enviaria).toEqual({
      ID_MANUTENCAO_MAN: 65,
      ST_DESCRICAO_MHIS: "Fornecedor agendado",
      DT_DATA_MHIS: "12/20/2026",
      FL_X: 1,
    });
    expect(fetch).not.toHaveBeenCalled();
    const ruim = await client.callTool({
      name: "atualizar_historico_manutencao",
      arguments: { campos: { "../x": 1 } },
    });
    expect(ruim.isError).toBe(true);
  });

  it("rota documentada: recusa campos fora da spec e exige os obrigatórios", async () => {
    const client = await connect(apiFetch(), config());
    const fora = await client.callTool({
      name: "cadastrar_vistoria",
      arguments: { campos: { ID_IMOVEL_IMO: 1, QUALQUER: 1 } },
    });
    expect(text(fora)).toContain("Campos não aceitos");
    const falta = await client.callTool({ name: "cadastrar_vistoria", arguments: { campos: { ID_IMOVEL_IMO: 1 } } });
    expect(text(falta)).toContain("DT_VISTORIA_VIS, FL_TIPO_VIS");
    const ok = json(
      await client.callTool({
        name: "cadastrar_vistoria",
        arguments: { campos: { ID_IMOVEL_IMO: 1, DT_VISTORIA_VIS: "2026-12-20", FL_TIPO_VIS: "entrada" } },
      }),
    );
    expect(ok.enviaria).toEqual({ ID_IMOVEL_IMO: 1, DT_VISTORIA_VIS: "12/20/2026", FL_TIPO_VIS: "entrada" });
  });

  it("atualizar_vistoria lê a vistoria e envia os campos atuais com só a mudança", async () => {
    const fetch = vi.fn(
      async (_url: string, init?: RequestInit) =>
        new Response(
          JSON.stringify(
            init?.method === "GET"
              ? {
                  data: [
                    {
                      id_vistoria_vis: "12",
                      dt_vistoria_vis: "01/15/2026",
                      st_observacao_vis: "Antiga",
                      id_vistoriador_vis: "3",
                    },
                  ],
                }
              : { status: "200" },
          ),
          { status: 200 },
        ),
    );
    const client = await connect(fetch as never, config());
    const args = { campos: { ID_VISTORIA_VIS: 12, ST_OBSERVACAO_VIS: "Nova" } };
    const previa = json(await client.callTool({ name: "atualizar_vistoria", arguments: args }));
    expect(previa.valoresAtuais).toEqual({ ST_OBSERVACAO_VIS: "Antiga" });
    expect(previa.enviaria).toEqual({
      ID_VISTORIA_VIS: 12,
      DT_VISTORIA_VIS: "01/15/2026",
      ST_OBSERVACAO_VIS: "Nova",
      ID_VISTORIADOR_VIS: "3",
    });
    const r = await client.callTool({
      name: "atualizar_vistoria",
      arguments: { ...args, confirmar: true, idPrevia: previa.idPrevia },
    });
    expect(r.isError).toBeFalsy();
    const put = fetch.mock.calls.find(([, init]) => init?.method === "PUT");
    expect(new URL(put![0]).pathname).toBe("/imobiliaria/api/vistorias");
  });

  it("financeira: aviso na prévia, teto de valor e gravação só com confirmação", async () => {
    const fetch = apiFetch();
    const { auditoria, linhas } = auditoriaEmMemoria();
    const client = await connect(
      fetch,
      config({
        SUPERLOGICA_ESCRITA: "liquidar_despesa_contrato,pagar_despesa_imovel_vago",
        ...FIN,
        SUPERLOGICA_ESCRITA_VALOR_MAXIMO: "1000",
      }),
      auditoria,
    );
    const { tools } = await client.listTools();
    const t = tools.find((x) => x.name === "liquidar_despesa_contrato")!;
    expect(t.description).toMatch(/^DINHEIRO: /);
    expect(t.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: true, idempotentHint: false });

    const caro = await client.callTool({
      name: "pagar_despesa_imovel_vago",
      arguments: { campos: { ID_LANCAMENTO_IMOD: 9, VL_PAGAMENTO: 1500 } },
    });
    expect(text(caro)).toContain("acima do teto");

    const args = { campos: { ID_LANCAMENTO_IMOD: 9130, DT_LIQUIDACAO_MOV: "14/12/2026", VL_PAGAMENTO: 170 } };
    const previa = json(await client.callTool({ name: "liquidar_despesa_contrato", arguments: args }));
    expect(previa.atencao).toContain("Financeira");
    expect(fetch).not.toHaveBeenCalled();
    await client.callTool({
      name: "liquidar_despesa_contrato",
      arguments: { ...args, confirmar: true, idPrevia: previa.idPrevia },
    });
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("https://api.exemplo.test/imobiliaria/api/despesas/liquidar");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(init?.body as string)).toEqual({
      ID_LANCAMENTO_IMOD: 9130,
      DT_LIQUIDACAO_MOV: "12/14/2026",
      VL_PAGAMENTO: 170,
    });
    expect(linhas.map((l) => l.evento)).toEqual(["previa", "tentativa", "sucesso"]);
  });
});

describe("fabricaErp (servidor HTTP: um servidor MCP por requisição)", () => {
  it("a prévia emitida por um servidor vale no seguinte, e só uma vez", async () => {
    const fetch = apiFetch();
    const criar = fabricaErp({ ...loadErpConfig(ENV), escrita: escritaCfg() }, fetch);
    const cliente = async () => {
      const client = new Client({ name: "teste", version: "0.0.0" });
      const [a, b] = InMemoryTransport.createLinkedPair();
      await Promise.all([criar().connect(a), client.connect(b)]);
      return client;
    };
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const args = { idContrato: 51, texto: "Inquilino avisou da saída." };
    const previa = json(await (await cliente()).callTool({ name: "adicionar_historico_contrato", arguments: args }));
    const confirmar = { ...args, confirmar: true, idPrevia: previa.idPrevia };
    const ok = await (await cliente()).callTool({ name: "adicionar_historico_contrato", arguments: confirmar });
    expect(ok.isError).toBeFalsy();
    const repetida = await (await cliente()).callTool({ name: "adicionar_historico_contrato", arguments: confirmar });
    expect(text(repetida)).toContain("já foi usada");
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
