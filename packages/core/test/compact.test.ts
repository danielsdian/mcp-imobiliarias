// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
import { describe, expect, it } from "vitest";
import { compact, formatResult } from "../src/server.js";

describe("compact", () => {
  it("remove campos vazios de forma recursiva e mantém zeros e falsos", () => {
    expect(
      compact({ a: null, b: "", c: [], d: {}, e: 0, f: false, g: { h: null, i: "x" }, j: [{ k: "" }, { l: 1 }] }),
    ).toEqual({ e: 0, f: false, g: { i: "x" }, j: [{ l: 1 }] });
  });

  it("formatResult devolve JSON sem indentação e sem campos vazios", () => {
    const text = formatResult({ nome: "Fulano", vazio: null }, { maskSensitive: true, maxResponseChars: 1000 });
    expect(text).toBe('{"nome":"Fulano"}');
  });
});
