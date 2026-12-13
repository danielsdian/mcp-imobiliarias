// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it, vi } from "vitest";
import { GoogleContactsClient } from "../src/client.js";
import { GoogleContactsWriter } from "../src/escrita.js";
import { createGoogleServer } from "../src/server.js";

const CFG = { clientId: "i", clientSecret: "s", refreshToken: "r", timeoutMs: 1000 };

const CONTATO = {
  resourceName: "people/c1",
  etag: "etag-1",
  names: [{ displayName: "Joao Inquilino AP12" }],
  phoneNumbers: [{ value: "(19) 8888-0002", type: "mobile" }, { value: "(19) 3333-0002", type: "home" }],
  emailAddresses: [{ value: "antigo@exemplo.com.br" }],
};

function googleFetch(contato: Record<string, unknown> = CONTATO) {
  return vi.fn(async (url: string, init?: RequestInit) => {
    if (url.startsWith("https://oauth2.googleapis.com/token")) {
      return new Response(JSON.stringify({ access_token: "at", expires_in: 3600 }));
    }
    if (init?.method === "PATCH" || init?.method === "POST") {
      const body = JSON.parse(String(init.body));
      const id = init.method === "POST" ? { resourceName: "people/c9" } : {};
      return new Response(JSON.stringify({ ...contato, ...body, ...id }));
    }
    return new Response(JSON.stringify(contato));
  });
}

function writer(fetch = googleFetch(), auditoria = vi.fn()) {
  return { w: new GoogleContactsWriter(new GoogleContactsClient(CFG, fetch), 1000, fetch, auditoria), fetch, auditoria };
}

const PEDIDO = {
  id: "people/c1",
  nome: "João Inquilino",
  adicionarTelefones: ["(19) 98888-0002", "(19) 97777-0003"],
  removerTelefones: ["19 3333-0002"],
  adicionarEmails: ["Novo@Exemplo.com.br"],
};

describe("atualizar contato", () => {
  it("sem confirmação só lê e devolve a prévia", async () => {
    const { w, fetch, auditoria } = writer();
    const r = (await w.atualizar(PEDIDO)) as Record<string, unknown>;
    expect(r).toMatchObject({
      acao: "previa",
      antes: { nome: "Joao Inquilino AP12", telefones: ["(19) 8888-0002", "(19) 3333-0002"] },
      depois: {
        nome: "João Inquilino",
        telefones: ["(19) 8888-0002", "+5519977770003"],
        emails: ["antigo@exemplo.com.br", "novo@exemplo.com.br"],
      },
      campos_alterados: ["names", "phoneNumbers", "emailAddresses"],
    });
    // O celular sem o nono dígito já é o mesmo número: não duplica.
    expect((r.avisos as string[]).join(" ")).toContain("já está no contato");
    expect(r.codigoConfirmacao).toMatch(/^[a-f0-9]{12}$/);
    const metodos = fetch.mock.calls.filter(([u]) => !u.includes("oauth2")).map(([, i]) => i?.method);
    expect(metodos).toEqual(["GET"]);
    expect(auditoria).not.toHaveBeenCalled();
  });

  it("com o código da prévia grava por PATCH na rota fixa, com etag, e audita sem valores", async () => {
    const { w, fetch, auditoria } = writer();
    const previa = (await w.atualizar(PEDIDO)) as { codigoConfirmacao: string };
    const r = (await w.atualizar({ ...PEDIDO, confirmacao: previa.codigoConfirmacao })) as { acao: string };
    expect(r.acao).toBe("gravado");

    const patch = fetch.mock.calls.find(([, i]) => i?.method === "PATCH")!;
    const url = new URL(patch[0]);
    expect(url.origin + url.pathname).toBe("https://people.googleapis.com/v1/people/c1:updateContact");
    expect(url.searchParams.get("updatePersonFields")).toBe("names,phoneNumbers,emailAddresses");
    expect(patch[1]?.headers).toMatchObject({ Authorization: "Bearer at" });
    const body = JSON.parse(String(patch[1]?.body));
    expect(body.etag).toBe("etag-1");
    expect(body.names).toEqual([{ unstructuredName: "João Inquilino" }]);
    expect(body.phoneNumbers).toEqual([
      { value: "(19) 8888-0002", type: "mobile" },
      { value: "+5519977770003", type: "mobile" },
    ]);

    expect(auditoria).toHaveBeenCalledTimes(1);
    const linha = auditoria.mock.calls[0][0] as string;
    expect(linha).toContain("atualizar people/c1 campos=names,phoneNumbers,emailAddresses");
    expect(linha).not.toContain("João");
    expect(linha).not.toContain("97777");
  });

  it("recusa código errado ou contato alterado depois da prévia, sem gravar", async () => {
    const { w, fetch } = writer();
    const previa = (await w.atualizar(PEDIDO)) as { codigoConfirmacao: string };
    await expect(w.atualizar({ ...PEDIDO, nome: "Outro Nome", confirmacao: previa.codigoConfirmacao })).rejects.toThrow(
      "não corresponde",
    );

    const mudou = writer(googleFetch({ ...CONTATO, etag: "etag-2" }));
    await expect(mudou.w.atualizar({ ...PEDIDO, confirmacao: previa.codigoConfirmacao })).rejects.toThrow("não corresponde");
    for (const f of [fetch, mudou.fetch]) {
      expect(f.mock.calls.some(([, i]) => i?.method === "PATCH")).toBe(false);
    }
  });

  it("não grava quando nada muda e valida o id", async () => {
    const { w } = writer();
    expect(await w.atualizar({ id: "people/c1", adicionarTelefones: ["19 98888-0002"] })).toMatchObject({ acao: "nada_a_gravar" });
    await expect(w.atualizar({ id: "people/../x", nome: "x" })).rejects.toThrow("inválido");
  });
});

describe("criar contato", () => {
  it("prévia, depois POST em people:createContact com o código", async () => {
    const { w, fetch, auditoria } = writer();
    const pedido = { nome: "Zé Novo", telefones: ["(19) 94444-0006"], emails: ["ze@exemplo.com.br"] };
    const previa = (await w.criar(pedido)) as { acao: string; codigoConfirmacao: string };
    expect(previa.acao).toBe("previa");
    expect(fetch).not.toHaveBeenCalled();

    await w.criar({ ...pedido, confirmacao: previa.codigoConfirmacao });
    const post = fetch.mock.calls.find(([, i]) => i?.method === "POST" && !String(i?.body).includes("grant_type"))!;
    expect(new URL(post[0]).pathname).toBe("/v1/people:createContact");
    expect(JSON.parse(String(post[1]?.body))).toEqual({
      names: [{ unstructuredName: "Zé Novo" }],
      phoneNumbers: [{ value: "+5519944440006", type: "mobile" }],
      emailAddresses: [{ value: "ze@exemplo.com.br" }],
    });
    expect(auditoria.mock.calls[0][0]).toContain("criar people/c9");
  });

  it("recusa telefone ou e-mail inválido", async () => {
    const { w } = writer();
    await expect(w.criar({ nome: "X", telefones: ["123"] })).rejects.toThrow("telefone");
    await expect(w.criar({ nome: "X", emails: ["sem-arroba"] })).rejects.toThrow("e-mail");
  });
});

describe("servidor com e sem escrita", () => {
  async function ferramentas(escrita: boolean) {
    const server = createGoogleServer({ ...CFG, maxResponseChars: 60_000, maskSensitive: true, escrita }, googleFetch(), vi.fn());
    const client = new Client({ name: "teste", version: "0.0.0" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(a), client.connect(b)]);
    return (await client.listTools()).tools;
  }

  it("sem GOOGLE_CONTATOS_ESCRITA não registra ferramentas de escrita", async () => {
    const tools = await ferramentas(false);
    expect(tools.map((t) => t.name)).not.toContain("atualizar_contato_google");
    expect(tools.every((t) => t.annotations?.readOnlyHint === true)).toBe(true);
  });

  it("com escrita, as ferramentas novas saem marcadas como não somente leitura", async () => {
    const tools = Object.fromEntries((await ferramentas(true)).map((t) => [t.name, t]));
    expect(Object.keys(tools)).toHaveLength(6);
    expect(tools.atualizar_contato_google.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: true });
    expect(tools.criar_contato_google.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: false });
    expect(tools.listar_contatos_google.annotations?.readOnlyHint).toBe(true);
  });
});
