// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/** Cópias de `test-utils/fixtures-seguranca.json` são validadas também no mcp-whatsapp (Python), no mcp-google-contatos e no mcp-scaza. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { classifyField, MASK, maskDocumentsInText, maskSensitive } from "../src/mask.js";
import { mesmoTelefone, normalizarTelefone, separarTelefones } from "../src/telefone.js";

interface Fixtures {
  documentos_em_texto: Array<{ entrada: string; esperado: string }>;
  campos: Record<"documento" | "bancario" | "segredo" | "protegido_por_prefixo" | "comum", string[]>;
  valores_numericos_de_11_digitos_em_campos_protegidos: Array<{ campo: string; valor: number }>;
  telefones: Array<{ entrada: string; e164: string | null; semDdd: boolean }>;
  telefones_nao_geograficos: string[];
  telefones_separados: Array<{ entrada: string; partes: string[] }>;
}

const F = JSON.parse(
  readFileSync(new URL("../../../test-utils/fixtures-seguranca.json", import.meta.url), "utf8"),
) as Fixtures;

describe("fixtures compartilhadas: documentos em texto", () => {
  it.each(F.documentos_em_texto)("$entrada", ({ entrada, esperado }) => {
    expect(maskDocumentsInText(entrada)).toBe(esperado);
  });
});

describe("fixtures compartilhadas: campos", () => {
  it.each(F.campos.documento)("%s é documento", (k) => expect(classifyField(k)).toBe("document"));
  it.each(F.campos.bancario)("%s é bancário", (k) => expect(classifyField(k)).toBe("bank"));
  it.each(F.campos.segredo)("%s é segredo", (k) => expect(classifyField(k)).toBe("secret"));
  it.each(F.campos.protegido_por_prefixo)("%s nunca é mascarado (prefixo id_/fl_/dt_/vl_)", (k) =>
    expect(classifyField(k)).toBeNull(),
  );
  it.each(F.campos.comum)("%s não é sensível", (k) => expect(classifyField(k)).toBeNull());

  it.each(F.valores_numericos_de_11_digitos_em_campos_protegidos)(
    "$campo com 11 dígitos passa intacto",
    ({ campo, valor }) => {
      expect(maskSensitive({ [campo]: valor })).toEqual({ [campo]: valor });
    },
  );

  it("campos sensíveis viram a máscara na travessia", () => {
    const entrada = Object.fromEntries(
      [...F.campos.documento, ...F.campos.bancario, ...F.campos.segredo].map((k) => [k, "valor-sigiloso-123"]),
    );
    for (const v of Object.values(maskSensitive(entrada) as Record<string, unknown>)) {
      expect(v).not.toBe("valor-sigiloso-123");
      expect(String(v)).not.toContain("sigiloso");
    }
    expect(maskSensitive({ senha: "x" })).toEqual({ senha: MASK });
  });
});

describe("fixtures compartilhadas: telefones", () => {
  it.each(F.telefones)("$entrada", ({ entrada, e164, semDdd }) => {
    const n = normalizarTelefone(entrada);
    expect(n).toBeDefined();
    expect(n!.e164 ?? null).toBe(e164);
    expect(n!.semDdd).toBe(semDdd);
  });

  it("todos os formatos do mesmo celular se igualam", () => {
    const iguais = F.telefones.filter((t) => t.e164 === "+5511900000001").map((t) => normalizarTelefone(t.entrada)!);
    expect(iguais.length).toBeGreaterThan(5);
    for (const t of iguais) expect(mesmoTelefone(iguais[0], t)).toBe(true);
  });

  it("sem DDD casa pelos 8 últimos dígitos", () => {
    expect(mesmoTelefone(normalizarTelefone("90000-0001")!, normalizarTelefone("(11) 90000-0001")!)).toBe(true);
    expect(mesmoTelefone(normalizarTelefone("90000-0009")!, normalizarTelefone("(11) 90000-0001")!)).toBe(false);
  });
});

describe("fixtures compartilhadas: 0800 e separadores", () => {
  it.each(F.telefones_nao_geograficos)("%s não vira DDD", (entrada) => {
    const n = normalizarTelefone(entrada)!;
    expect(n.e164).toBeUndefined();
    expect(n.chave).toBe(entrada.replace(/\D/g, ""));
  });

  it.each(F.telefones_separados)("separa $entrada", ({ entrada, partes }) => {
    expect(separarTelefones(entrada)).toEqual(partes);
  });
});
