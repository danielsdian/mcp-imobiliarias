// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { limparEnvDaExtensao } from "../src/extensao.js";

describe("ambiente da extensão .mcpb", () => {
  it("remove campos vazios e não substituídos, mantém os preenchidos", () => {
    const env = { A: "", B: "  ", C: "${user_config.escrita}", D: "valor", E: "x${user_config.y}" };
    expect(limparEnvDaExtensao(env)).toEqual({ D: "valor", E: "x${user_config.y}" });
  });
});

describe("manifestos .mcpb dos conectores", () => {
  const raiz = join(dirname(fileURLToPath(import.meta.url)), "../../..");
  const lerFontes = (dir: string): string =>
    readdirSync(dir, { withFileTypes: true, recursive: true })
      .filter((f) => f.isFile() && f.name.endsWith(".ts"))
      .map((f) => readFileSync(join(f.parentPath, f.name), "utf8"))
      .join("\n");

  for (const nome of ["superlogica-erp", "google-contatos", "scaza"]) {
    it(nome, () => {
      const pasta = join(raiz, "connectors", nome);
      const m = JSON.parse(readFileSync(join(pasta, "manifest.json"), "utf8"));
      expect(m.version).toBe(JSON.parse(readFileSync(join(pasta, "package.json"), "utf8")).version);
      expect(m.server.mcp_config.args).toEqual(["${__dirname}/server/index.js"]);
      // O Desktop fala com a extensão por stdio, mesmo que MCP_TRANSPORTE=http esteja no ambiente.
      const { MCP_TRANSPORTE, ...env } = m.server.mcp_config.env;
      expect(MCP_TRANSPORTE).toBe("stdio");

      const fontes = lerFontes(join(pasta, "src"));
      const usados = new Set<string>();
      for (const [variavel, valor] of Object.entries<string>(env)) {
        expect(fontes, `${variavel} não é lida pelo conector`).toContain(variavel);
        const chave = /^\$\{user_config\.(\w+)\}$/.exec(valor)?.[1];
        expect(m.user_config[chave ?? ""], `${variavel} sem campo em user_config`).toBeDefined();
        usados.add(chave!);
      }
      for (const [chave, campo] of Object.entries<{ sensitive?: boolean }>(m.user_config)) {
        expect(usados.has(chave), `${chave} não chega ao servidor`).toBe(true);
        if (/token|secret|segredo/.test(chave)) expect(campo.sensitive, `${chave} deve ser sensitive`).toBe(true);
      }
    });
  }

  it("whatsapp", () => {
    const pasta = join(raiz, "connectors", "whatsapp");
    const m = JSON.parse(readFileSync(join(pasta, "manifest.json"), "utf8"));
    expect(m.version).toBe(readFileSync(join(pasta, "version.txt"), "utf8").trim());
    const { WA_MCP_TRANSPORT, ...env } = m.server.mcp_config.env;
    expect(WA_MCP_TRANSPORT).toBe("stdio");
    const fontes = readdirSync(join(pasta, "mcp"))
      .filter((f) => f.endsWith(".py"))
      .map((f) => readFileSync(join(pasta, "mcp", f), "utf8"))
      .join("\n");
    for (const [variavel, valor] of Object.entries<string>(env)) {
      expect(fontes, `${variavel} não é lida pelo MCP`).toContain(variavel);
      const chave = /^\$\{user_config\.(\w+)\}$/.exec(String(valor))?.[1];
      expect(m.user_config[chave ?? ""], `${variavel} sem campo em user_config`).toBeDefined();
    }
  });
});
