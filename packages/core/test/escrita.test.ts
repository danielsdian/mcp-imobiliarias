// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
import { describe, expect, it, vi } from "vitest";
import {
  AuditoriaEscrita,
  ErroPrevia,
  hashConteudo,
  jsonCanonico,
  Previas,
  VALIDADE_PREVIA_PADRAO_MS,
} from "../src/escrita.js";
import { ApiError } from "../src/http.js";

const SEGREDO = Buffer.alloc(32, 7);
const T0 = 1_800_000_000_000;

function previas(validadeMs = 60_000, agora: () => number = () => T0, segredo = SEGREDO) {
  return new Previas(segredo, validadeMs, agora);
}

describe("conteúdo canônico", () => {
  it("ordena as chaves em qualquer profundidade", () => {
    expect(jsonCanonico({ b: 1, a: [2, { d: 3, c: 4 }] })).toBe('{"a":[2,{"c":4,"d":3}],"b":1}');
    expect(hashConteudo({ a: 1, b: 2 })).toBe(hashConteudo({ b: 2, a: 1 }));
    expect(hashConteudo({ a: 1 })).not.toBe(hashConteudo({ a: "1" }));
  });

  it("ignora chaves undefined, como o JSON.stringify", () => {
    expect(jsonCanonico({ a: 1, b: undefined, c: { d: undefined } })).toBe('{"a":1,"c":{}}');
    expect(hashConteudo({ nome: "Ana", email: undefined })).toBe(hashConteudo({ nome: "Ana" }));
    const p = previas();
    const { idPrevia } = p.emitir("acao", { nome: "Ana" });
    expect(() => p.consumir("acao", { nome: "Ana", telefone: undefined }, idPrevia)).not.toThrow();
  });
});

describe("prévia: caminho feliz", () => {
  it("emite, confere e só vale uma vez", () => {
    const p = previas();
    const { idPrevia, expiraEm } = p.emitir("criar", { nome: "A" }, "alvo-1");
    expect(expiraEm).toBe(new Date(T0 + 60_000).toISOString());
    expect(() => p.consumir("criar", { nome: "A" }, idPrevia, "alvo-1")).not.toThrow();
    expect(() => p.consumir("criar", { nome: "A" }, idPrevia, "alvo-1")).toThrow("já foi usada");
  });

  it("a ordem das chaves do conteúdo não importa", () => {
    const p = previas();
    const { idPrevia } = p.emitir("x", { a: 1, b: { c: 2, d: 3 } });
    expect(() => p.consumir("x", { b: { d: 3, c: 2 }, a: 1 }, idPrevia)).not.toThrow();
  });

  it("a validade padrão é de 10 minutos e é configurável", () => {
    expect(VALIDADE_PREVIA_PADRAO_MS).toBe(600_000);
    const sem = new Previas(SEGREDO, undefined, () => T0).emitir("x", {});
    expect(Number(sem.idPrevia.split(".")[0])).toBe(T0 + 600_000);
    const com = new Previas(SEGREDO, 15 * 60_000, () => T0).emitir("x", {});
    expect(Number(com.idPrevia.split(".")[0])).toBe(T0 + 900_000);
  });
});

describe("prévia: cenários adversariais", () => {
  it("payload adulterado depois da prévia é recusado e não consome o id", () => {
    const p = previas();
    const { idPrevia } = p.emitir("atualizar", { id: "c1", telefone: "111" }, "c1");
    expect(() => p.consumir("atualizar", { id: "c1", telefone: "999" }, idPrevia, "c1")).toThrow("não corresponde");
    expect(() => p.consumir("atualizar", { id: "c1", telefone: "111" }, idPrevia, "c1")).not.toThrow();
  });

  it("ação trocada é recusada", () => {
    const p = previas();
    const { idPrevia } = p.emitir("cadastrar", { a: 1 });
    expect(() => p.consumir("atualizar", { a: 1 }, idPrevia)).toThrow("não corresponde");
  });

  it("identificador trocado (outro contato, outra rota) é recusado", () => {
    const p = previas();
    const { idPrevia } = p.emitir("atualizar", { a: 1 }, "people/c1");
    expect(() => p.consumir("atualizar", { a: 1 }, idPrevia, "people/c2")).toThrow("não corresponde");
    expect(() => p.consumir("atualizar", { a: 1 }, idPrevia, "")).toThrow("não corresponde");
  });

  it("os campos do digest não se confundem ao serem concatenados", () => {
    const p = previas();
    const { idPrevia } = p.emitir("ab", {}, "c");
    expect(() => p.consumir("a", {}, idPrevia, "bc")).toThrow("não corresponde");
  });

  it("expiração adulterada invalida a assinatura (não dá para estender a validade)", () => {
    let agora = T0;
    const p = previas(60_000, () => agora);
    const { idPrevia } = p.emitir("x", {});
    const [, assinatura] = idPrevia.split(".");
    agora = T0 + 120_000;
    expect(() => p.consumir("x", {}, `${T0 + 600_000}.${assinatura}`)).toThrow("não corresponde");
  });

  it("prévia expirada é recusada", () => {
    let agora = T0;
    const p = previas(60_000, () => agora);
    const { idPrevia } = p.emitir("x", {});
    agora = T0 + 60_001;
    expect(() => p.consumir("x", {}, idPrevia)).toThrow("expirou");
  });

  it("no instante exato da expiração ainda vale", () => {
    let agora = T0;
    const p = previas(60_000, () => agora);
    const { idPrevia } = p.emitir("x", {});
    agora = T0 + 60_000;
    expect(() => p.consumir("x", {}, idPrevia)).not.toThrow();
  });

  it("assinatura inválida, trocada de um caractere ou truncada é recusada", () => {
    const p = previas();
    const { idPrevia } = p.emitir("x", {});
    const [expira, assinatura] = idPrevia.split(".");
    const trocado = assinatura.slice(0, -1) + (assinatura.endsWith("A") ? "B" : "A");
    expect(() => p.consumir("x", {}, `${expira}.${trocado}`)).toThrow("não corresponde");
    expect(() => p.consumir("x", {}, `${expira}.${assinatura.slice(0, 20)}`)).toThrow("ausente ou inválido");
    expect(() => p.consumir("x", {}, `${expira}.${assinatura}AA`)).toThrow("ausente ou inválido");
    expect(() => p.consumir("x", {}, `${expira}.`)).toThrow("ausente ou inválido");
    expect(() => p.consumir("x", {}, `${expira}.${"A".repeat(43)}`)).toThrow("não corresponde");
  });

  it.each([undefined, "", "abc", "123.abc", ".", "1800000000000", `${T0}.${"!".repeat(43)}`])(
    "id malformado %j é recusado",
    (id) => {
      expect(() => previas().consumir("x", {}, id)).toThrow("ausente ou inválido");
    },
  );

  it("segredo diferente (outro processo) não aceita a prévia; o mesmo segredo aceita", () => {
    const { idPrevia } = previas().emitir("x", { a: 1 });
    expect(() => previas(60_000, () => T0, Buffer.alloc(32, 8)).consumir("x", { a: 1 }, idPrevia)).toThrow(
      "não corresponde",
    );
    expect(() => previas().consumir("x", { a: 1 }, idPrevia)).not.toThrow();
  });

  it("segredo aleatório por padrão: duas instâncias não se aceitam", () => {
    const { idPrevia } = new Previas().emitir("x", {});
    expect(() => new Previas().consumir("x", {}, idPrevia)).toThrow("não corresponde");
  });

  it("a comparação da assinatura usa timingSafeEqual", async () => {
    vi.resetModules();
    const chamadas: number[] = [];
    vi.doMock("node:crypto", async (original) => {
      const real = await original<typeof import("node:crypto")>();
      return {
        ...real,
        timingSafeEqual: (a: NodeJS.ArrayBufferView, b: NodeJS.ArrayBufferView) => {
          chamadas.push(a.byteLength);
          return real.timingSafeEqual(a, b);
        },
      };
    });
    const { Previas: Isolada } = await import("../src/escrita.js");
    const p = new Isolada(SEGREDO, 60_000, () => T0);
    p.consumir("x", {}, p.emitir("x", {}).idPrevia);
    vi.doUnmock("node:crypto");
    expect(chamadas).toEqual([43]);
  });

  it("os erros são ErroPrevia e ApiError, sem vazar segredo nem assinatura esperada", () => {
    const p = previas();
    const { idPrevia } = p.emitir("x", {});
    try {
      p.consumir("x", { a: 1 }, idPrevia);
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(ErroPrevia);
      expect(err).toBeInstanceOf(ApiError);
      expect((err as Error).message).not.toContain(idPrevia.split(".")[1]);
      expect((err as Error).message).not.toContain(SEGREDO.toString("hex"));
    }
  });

  it("limpa os ids usados já expirados (sem crescer para sempre)", () => {
    let agora = T0;
    const p = previas(1_000, () => agora);
    for (let i = 0; i < 5; i++) p.consumir("x", { i }, p.emitir("x", { i }).idPrevia);
    agora += 5_000;
    p.consumir("x", {}, p.emitir("x", {}).idPrevia);
    expect((p as unknown as { usadas: Map<string, number> }).usadas.size).toBe(1);
  });
});

describe("auditoria", () => {
  function auditoria(arquivo?: string) {
    const stderr: string[] = [];
    const anexados: string[] = [];
    const a = new AuditoriaEscrita(
      "conector-teste",
      "operador-1",
      arquivo,
      (l) => stderr.push(l),
      (_f, l) => anexados.push(l),
      () => new Date(T0),
    );
    return { a, stderr, anexados };
  }
  const base = { ferramenta: "f", metodo: "POST", rota: "/r" } as const;

  it("grava uma linha JSON em stderr e, com arquivo, também nele", () => {
    const { a, stderr, anexados } = auditoria("/tmp/a.jsonl");
    a.registrar({ ...base, evento: "previa", previa: "abcd1234" });
    expect(stderr).toHaveLength(1);
    expect(anexados).toEqual(stderr);
    expect(JSON.parse(stderr[0])).toEqual({
      ts: new Date(T0).toISOString(),
      conector: "conector-teste",
      operador: "operador-1",
      ...base,
      evento: "previa",
      previa: "abcd1234",
    });
  });

  it("sem arquivo, só stderr", () => {
    const { a, anexados } = auditoria();
    a.registrar({ ...base, evento: "sucesso" });
    expect(anexados).toEqual([]);
  });

  it("falha no arquivo sobe o erro (quem chama recusa a escrita)", () => {
    const a = new AuditoriaEscrita(
      "c",
      undefined,
      "/x",
      () => {},
      () => {
        throw new Error("disco cheio");
      },
    );
    expect(() => a.registrar({ ...base, evento: "tentativa" })).toThrow("disco cheio");
  });

  it("mascara CPF, CNPJ e dados bancários que escapem em campos e motivo", () => {
    const { a, stderr } = auditoria();
    a.registrar({
      ...base,
      evento: "recusada",
      campos: { ID_X: 1, ST_CPF_PES: "529.982.247-25", st_conta_cb: "12345-6", obs: "doc 11444777000161" },
      motivo: "erro ao gravar CPF 529.982.247-25",
    } as never);
    const linha = stderr[0];
    expect(linha).not.toContain("529.982.247-25");
    expect(linha).not.toContain("11444777000161");
    expect(linha).not.toContain("12345-6");
    const r = JSON.parse(linha);
    expect(r.campos.ID_X).toBe(1);
    expect(r.motivo).toBe("erro ao gravar CPF ***.982.247-**");
  });

  it("o registro do chamador não sobrescreve ts, conector nem operador", () => {
    const { a, stderr } = auditoria();
    a.registrar({ ...base, evento: "previa", ts: "falso", conector: "outro", operador: "intruso" } as never);
    expect(JSON.parse(stderr[0])).toMatchObject({
      ts: new Date(T0).toISOString(),
      conector: "conector-teste",
      operador: "operador-1",
    });
  });

  it("não deixa a linha quebrar o JSON Lines: quebras de linha no motivo viram escape", () => {
    const { a, stderr } = auditoria();
    a.registrar({ ...base, evento: "falha", motivo: "linha1\nlinha2" });
    expect(stderr[0]).not.toContain("\n");
  });
});
