// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
import { afterEach, describe, expect, it, vi } from "vitest";

const connect = vi.fn(async () => undefined);
vi.mock("@modelcontextprotocol/server/stdio", () => ({ StdioServerTransport: class {} }));

afterEach(() => vi.restoreAllMocks());

async function rodar(build: () => never | { server: { connect: typeof connect }; summary: string; versao?: string }) {
  const { runStdio } = await import("../src/stdio.js");
  const exit = vi.spyOn(process, "exit").mockImplementation((() => undefined) as never);
  const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
  runStdio("conector-teste", build as never);
  await new Promise((r) => setTimeout(r, 10));
  return { exit, err };
}

describe("runStdio", () => {
  it("conecta o transporte e loga só em stderr", async () => {
    const out = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const { exit, err } = await rodar(() => ({ server: { connect }, summary: "3 ferramentas" }));
    expect(connect).toHaveBeenCalledOnce();
    expect(err).toHaveBeenCalledWith(expect.stringContaining("conector-teste v"));
    expect(out).not.toHaveBeenCalled();
    expect(exit).not.toHaveBeenCalled();
  });

  it("loga a versão do conector quando ela vem do construtor", async () => {
    const { err } = await rodar(() => ({ server: { connect }, summary: "3 ferramentas", versao: "1.2.3" }));
    expect(err).toHaveBeenCalledWith("conector-teste v1.2.3 pronto (stdio). 3 ferramentas");
  });

  it("erro de configuração sai com código 1 e mensagem amigável", async () => {
    const { ConfigError } = await import("../src/config.js");
    const { exit, err } = await rodar(() => {
      throw new ConfigError("falta variável");
    });
    expect(err).toHaveBeenCalledWith("[conector-teste] Erro de configuração: falta variável");
    expect(exit).toHaveBeenCalledWith(1);
  });

  it("erro inesperado também sai com código 1", async () => {
    const { exit, err } = await rodar(() => {
      throw new Error("boom");
    });
    expect(err).toHaveBeenCalledWith("[conector-teste] Erro fatal:", expect.any(Error));
    expect(exit).toHaveBeenCalledWith(1);
  });
});
