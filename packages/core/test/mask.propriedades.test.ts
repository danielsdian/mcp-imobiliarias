// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Testes de propriedade (fuzzing) da máscara LGPD com fast-check: em vez de exemplos fixos, o
 * fast-check gera milhares de CPFs, CNPJs e estruturas JSON aleatórias e procura um contraexemplo.
 */
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { isValidCnpj, isValidCpf, MASK, maskDocumentsInText, maskSensitive } from "../src/mask.js";

const digito = fc.integer({ min: 0, max: 9 });

/** CPF válido: 9 dígitos aleatórios (não todos iguais) mais os 2 verificadores. */
const cpfValido = fc
  .array(digito, { minLength: 9, maxLength: 9 })
  .filter((d) => new Set(d).size > 1)
  .map((d) => {
    const dv = (base: number[]) => {
      const soma = base.reduce((s, n, i) => s + n * (base.length + 1 - i), 0);
      const r = (soma * 10) % 11;
      return r === 10 ? 0 : r;
    };
    const d1 = dv(d);
    const d2 = dv([...d, d1]);
    return [...d, d1, d2].join("");
  });

/** CNPJ numérico válido: 12 dígitos aleatórios (não todos iguais) mais os 2 verificadores. */
const cnpjValido = fc
  .array(digito, { minLength: 12, maxLength: 12 })
  .filter((d) => new Set(d).size > 1)
  .map((d) => {
    const dv = (base: number[]) => {
      const pesos = base.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
      const r = base.reduce((s, n, i) => s + n * pesos[i], 0) % 11;
      return r < 2 ? 0 : 11 - r;
    };
    const d1 = dv(d);
    const d2 = dv([...d, d1]);
    return [...d, d1, d2].join("");
  });

const formatarCpf = (c: string) => `${c.slice(0, 3)}.${c.slice(3, 6)}.${c.slice(6, 9)}-${c.slice(9)}`;
const formatarCnpj = (c: string) =>
  `${c.slice(0, 2)}.${c.slice(2, 5)}.${c.slice(5, 8)}/${c.slice(8, 12)}-${c.slice(12)}`;

/** Texto livre ao redor do documento, sem dígitos colados (senão o número deixa de ser um documento isolado). */
const moldura = fc.string({ maxLength: 40 }).map((s) => s.replace(/[0-9A-Za-z]/g, " "));

describe("máscara LGPD: propriedades", () => {
  it("o gerador produz CPFs e CNPJs que o validador aceita", async () => {
    await fc.assert(
      fc.property(cpfValido, (c) => {
        expect(isValidCpf(c)).toBe(true);
      }),
    );
    await fc.assert(
      fc.property(cnpjValido, (c) => {
        expect(isValidCnpj(c)).toBe(true);
      }),
    );
  });

  it("nenhum CPF válido sobra inteiro num texto livre, com ou sem pontuação", async () => {
    await fc.assert(
      fc.property(cpfValido, moldura, moldura, fc.boolean(), (cpf, antes, depois, formatado) => {
        const saida = maskDocumentsInText(`${antes}${formatado ? formatarCpf(cpf) : cpf}${depois}`);
        expect(saida.replace(/\D/g, "")).not.toContain(cpf);
        expect(saida).not.toContain(formatarCpf(cpf));
      }),
    );
  });

  it("nenhum CNPJ válido sobra inteiro num texto livre, com ou sem pontuação", async () => {
    await fc.assert(
      fc.property(cnpjValido, moldura, moldura, fc.boolean(), (cnpj, antes, depois, formatado) => {
        const saida = maskDocumentsInText(`${antes}${formatado ? formatarCnpj(cnpj) : cnpj}${depois}`);
        expect(saida.replace(/\D/g, "")).not.toContain(cnpj);
        expect(saida).not.toContain(formatarCnpj(cnpj));
      }),
    );
  });

  it("valor de campo de segredo nunca aparece na saída, em qualquer profundidade", async () => {
    const chave = fc.constantFrom("senha", "password", "token", "st_token", "apiKey", "client_secret");
    await fc.assert(
      fc.property(chave, fc.string({ minLength: 1 }), fc.integer({ min: 0, max: 3 }), (k, segredo, nivel) => {
        let dado: unknown = { [k]: segredo };
        for (let i = 0; i < nivel; i++) dado = { dados: [dado] };
        let saida = maskSensitive(dado) as Record<string, unknown>;
        for (let i = 0; i < nivel; i++) saida = (saida.dados as Record<string, unknown>[])[0];
        expect(saida[k]).toBe(MASK);
        expect(Object.keys(saida)).toEqual([k]);
      }),
    );
  });

  it("qualquer JSON é aceito sem erro e sem mutar a entrada", async () => {
    await fc.assert(
      fc.property(fc.jsonValue(), (dado) => {
        const copia = structuredClone(dado);
        expect(() => maskSensitive(dado)).not.toThrow();
        expect(dado).toEqual(copia);
      }),
    );
  });
});
