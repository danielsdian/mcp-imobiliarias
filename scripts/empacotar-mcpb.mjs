#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Gera as extensões do Claude Desktop (.mcpb) dos conectores Node em dist-mcpb/.
 * Uso: npm run mcpb [-- superlogica-erp google-contatos]
 * Cada pacote leva só manifest.json, LICENSE e server/index.js (um arquivo, sem node_modules).
 * Depois de empacotar, sobe o servidor do pacote com credenciais falsas e confere tools/list.
 * O .mcpb é um zip comum; para conferir com a CLI oficial: npx @anthropic-ai/mcpb validate <manifest>.
 */

import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { build } from "esbuild";
import { zipar } from "./zip.mjs";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..");
/** Credenciais falsas só para o teste de fumaça (nenhuma chamada HTTP acontece no tools/list). */
const CONECTORES = {
  "superlogica-erp": { SUPERLOGICA_APP_TOKEN: "teste", SUPERLOGICA_ACCESS_TOKEN: "teste" },
  "google-contatos": { GOOGLE_CLIENT_ID: "teste", GOOGLE_CLIENT_SECRET: "teste", GOOGLE_REFRESH_TOKEN: "teste" },
};

/** Resolve @mcp-imobiliarias/core/<arquivo>.js direto do código-fonte (sem precisar de tsc). */
const nucleoDoFonte = {
  name: "nucleo-do-fonte",
  setup(b) {
    b.onResolve({ filter: /^@mcp-imobiliarias\/core\/.+\.js$/ }, (args) => ({
      path: join(RAIZ, "packages/core/src", args.path.slice("@mcp-imobiliarias/core/".length).replace(/\.js$/, ".ts")),
    }));
  },
};

async function empacotar(nome) {
  const pasta = join(RAIZ, "connectors", nome);
  const manifesto = JSON.parse(readFileSync(join(pasta, "manifest.json"), "utf8"));
  const { version } = JSON.parse(readFileSync(join(pasta, "package.json"), "utf8"));
  if (manifesto.version !== version) throw new Error(`${nome}: manifest.json (${manifesto.version}) ≠ package.json (${version}).`);

  const saida = join(RAIZ, "dist-mcpb", nome);
  rmSync(saida, { recursive: true, force: true });
  mkdirSync(join(saida, "server"), { recursive: true });
  await build({
    stdin: {
      contents:
        'import { limparEnvDaExtensao } from "@mcp-imobiliarias/core/extensao.js";\n' +
        "limparEnvDaExtensao();\n" +
        'await import("./src/index.ts");\n',
      resolveDir: pasta,
      loader: "ts",
      sourcefile: "extensao.ts",
    },
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    outfile: join(saida, "server/index.js"),
    // Dependências CommonJS que chamam require() dentro do pacote ESM.
    banner: { js: 'import { createRequire as __cr } from "node:module"; const require = __cr(import.meta.url);' },
    legalComments: "eof",
    plugins: [nucleoDoFonte],
    logLevel: "warning",
  });

  const arquivo = join(RAIZ, "dist-mcpb", `${nome}-${version}.mcpb`);
  writeFileSync(
    arquivo,
    zipar({
      "manifest.json": readFileSync(join(pasta, "manifest.json")),
      LICENSE: readFileSync(join(RAIZ, "LICENSE")),
      "server/index.js": readFileSync(join(saida, "server/index.js")),
    }),
  );

  // Teste de fumaça: o servidor empacotado sobe e lista as ferramentas.
  const client = new Client({ name: "teste-mcpb", version: "0" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [join(saida, "server/index.js")],
      env: { PATH: process.env.PATH ?? "", ...CONECTORES[nome], SUPERLOGICA_ESCRITA: "${user_config.escrita}" },
      stderr: "ignore",
    }),
  );
  const { tools } = await client.listTools();
  await client.close();
  if (tools.length === 0) throw new Error(`${nome}: o servidor empacotado não listou ferramentas.`);
  console.error(`${arquivo} (${tools.length} ferramentas)`);
}

const pedidos = process.argv.slice(2);
for (const nome of pedidos.length > 0 ? pedidos : Object.keys(CONECTORES)) {
  if (!(nome in CONECTORES)) throw new Error(`Conector sem extensão .mcpb: ${nome}`);
  await empacotar(nome);
}
