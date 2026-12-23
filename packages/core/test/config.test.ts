// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
import { describe, expect, it } from "vitest";
import { ConfigError, loadCommonConfig } from "../src/config.js";

describe("configuração comum", () => {
  it("usa valores padrão", () => {
    expect(loadCommonConfig({})).toEqual({ timeoutMs: 20_000, maxResponseChars: 40_000, maskSensitive: true });
  });

  it("aceita MCP_* e, por compatibilidade, SUPERLOGICA_*", () => {
    expect(loadCommonConfig({ MCP_TIMEOUT_MS: "5000" }).timeoutMs).toBe(5000);
    expect(loadCommonConfig({ SUPERLOGICA_MASK_SENSITIVE: "false" }).maskSensitive).toBe(false);
    expect(loadCommonConfig({ MCP_MASK_SENSITIVE: "true", SUPERLOGICA_MASK_SENSITIVE: "false" }).maskSensitive).toBe(
      true,
    );
  });

  it("lê MCP_NOME sem espaços nas pontas e ignora vazio", () => {
    expect(loadCommonConfig({ MCP_NOME: "  Contatos Pessoal " }).nomeExibicao).toBe("Contatos Pessoal");
    expect(loadCommonConfig({ MCP_NOME: "  " }).nomeExibicao).toBeUndefined();
  });

  it("recusa números inválidos", () => {
    expect(() => loadCommonConfig({ MCP_TIMEOUT_MS: "abc" })).toThrow(ConfigError);
  });
});
