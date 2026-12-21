#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Gera as extensões do Claude Desktop (.mcpb) em dist-mcpb/.
 * Uso: npm run mcpb [-- superlogica-erp google-contatos scaza whatsapp]
 * - Node: manifest.json, LICENSE e server/index.js (um arquivo, sem node_modules).
 * - WhatsApp: o MCP Python com pyproject.toml e uv.lock gerados de mcp/requirements.txt
 *   (só aceita hashes que já estão nele); o Desktop roda com `uv run --frozen`. Exige uv.
 * Depois de empacotar, sobe o servidor como o Desktop subiria (comando e env do manifesto,
 * campos opcionais sem substituir) e confere tools/list.
 * O .mcpb é um zip comum; para conferir com a CLI oficial: npx @anthropic-ai/mcpb validate <manifest>.
 */

import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { build } from "esbuild";
import { zipar } from "./zip.mjs";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..");
/** Campos preenchidos no teste de fumaça (valores falsos; nenhuma chamada externa no tools/list). */
const CONECTORES = {
  "superlogica-erp": { app_token: "teste", access_token: "teste" },
  "google-contatos": { client_id: "teste", client_secret: "teste", refresh_token: "teste" },
  scaza: { usuario: "teste", senha: "teste" },
  whatsapp: { banco: join(tmpdir(), "mcpb-teste-messages.db") },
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

function resolverUv() {
  if (process.env.UV_BIN) return process.env.UV_BIN;
  const bin = process.platform === "win32" ? "uv.exe" : "uv";
  const sep = process.platform === "win32" ? ";" : ":";
  const candidatos = [
    join(homedir(), ".local", "bin", bin),
    join(homedir(), ".cargo", "bin", bin),
    "/usr/local/bin/uv",
    "/usr/bin/uv",
    "/opt/homebrew/bin/uv",
    ...(process.env.PATH ?? "")
      .split(sep)
      .filter(Boolean)
      .map((dir) => join(dir, bin)),
  ];
  const encontrado = candidatos.find((c) => existsSync(c));
  if (!encontrado) {
    throw new Error("Executável uv não encontrado; instale o uv, garanta que está no PATH ou defina UV_BIN.");
  }
  return encontrado;
}

function extrairPins(requisitos) {
  const pins = [];
  for (const bruta of requisitos.split(/\r?\n/)) {
    let linha = bruta.trim();
    if (!linha || linha.startsWith("#") || linha.startsWith("--hash=")) continue;
    if (linha.endsWith("\\")) linha = linha.slice(0, -1).trim();
    const idxHash = linha.indexOf("--hash=");
    if (idxHash !== -1) linha = linha.slice(0, idxHash).trim();
    if (!linha.includes("==")) continue;
    const [pinParte, marcadorParte] = linha.split(";");
    const pin = pinParte.trim();
    const marcador = marcadorParte?.trim();
    pins.push(marcador ? `${pin} ; ${marcador}` : pin);
  }
  return pins;
}

async function servidorNode(pasta, saida) {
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
    // Fixa as opções de TypeScript em vez de deixar o esbuild ler os tsconfig.json: a leitura concorrente
    // dos arquivos fazia o `"use strict"` aparecer em módulos diferentes a cada compilação, e o .mcpb
    // mudava de SHA-256 sem mudar o código. Mesmos valores de tsconfig.base.json.
    tsconfigRaw: { compilerOptions: { target: "ES2022", strict: true, alwaysStrict: true, esModuleInterop: true } },
    plugins: [nucleoDoFonte],
    logLevel: "warning",
  });
  return ["server/index.js"];
}

/** pyproject.toml com as versões exatas do requirements.txt e uv.lock conferido contra os hashes dele. */
function servidorPython(pasta, saida) {
  const mcp = join(pasta, "mcp");
  const server = join(saida, "server");
  const modulos = readdirSync(mcp)
    .filter((f) => f.endsWith(".py"))
    .sort((a, b) => a.localeCompare(b)); // a ordem do readdir depende do sistema de arquivos e mudaria o zip
  for (const f of modulos) copyFileSync(join(mcp, f), join(server, f));
  copyFileSync(join(pasta, "extensao/iniciar.py"), join(server, "iniciar.py"));

  const requisitos = readFileSync(join(mcp, "requirements.txt"), "utf8");
  const pins = extrairPins(requisitos);
  writeFileSync(
    join(server, "pyproject.toml"),
    '[project]\nname = "whatsapp-mcp"\nversion = "0"\nrequires-python = ">=3.13"\ndependencies = [\n' +
      pins.map((p) => `  ${JSON.stringify(p)},\n`).join("") +
      "]\n\n[tool.uv]\npackage = false\n",
  );
  execFileSync(resolverUv(), ["lock", "--quiet", "--directory", server], {
    stdio: ["ignore", "inherit", "inherit"],
  });

  const permitidos = new Set(requisitos.match(/sha256:[0-9a-f]{64}/g));
  const estranhos = (readFileSync(join(server, "uv.lock"), "utf8").match(/sha256:[0-9a-f]{64}/g) ?? []).filter(
    (h) => !permitidos.has(h),
  );
  if (estranhos.length > 0) throw new Error(`uv.lock tem ${estranhos.length} hash(es) fora de mcp/requirements.txt.`);
  return [...modulos, "iniciar.py", "pyproject.toml", "uv.lock"].map((f) => `server/${f}`);
}

async function testarFumaca(nome, manifesto, saida) {
  const { command, args, env } = manifesto.server.mcp_config;
  const campos = CONECTORES[nome];
  const ambiente = { PATH: process.env.PATH ?? "" };
  for (const v of ["HOME", "USERPROFILE", "APPDATA", "LOCALAPPDATA", "SystemRoot", "UV_CACHE_DIR"]) {
    if (process.env[v]) ambiente[v] = process.env[v];
  }
  for (const [variavel, valor] of Object.entries(env)) {
    ambiente[variavel] = valor.replace(/\$\{user_config\.(\w+)\}/g, (marca, chave) => campos[chave] ?? marca);
  }
  const client = new Client({ name: "teste-mcpb", version: "0" });
  await client.connect(
    new StdioClientTransport({
      command: command === "node" ? process.execPath : command,
      args: args.map((a) => a.replaceAll("${__dirname}", saida)),
      env: ambiente,
      stderr: "inherit",
    }),
  );
  const { tools } = await client.listTools();
  await client.close();
  if (tools.length === 0) throw new Error(`${nome}: o servidor empacotado não listou ferramentas.`);
  return tools.length;
}

async function empacotar(nome) {
  const pasta = join(RAIZ, "connectors", nome);
  const manifesto = JSON.parse(readFileSync(join(pasta, "manifest.json"), "utf8"));
  const python = manifesto.server.type === "python";
  const version = python
    ? readFileSync(join(pasta, "version.txt"), "utf8").trim()
    : JSON.parse(readFileSync(join(pasta, "package.json"), "utf8")).version;
  if (manifesto.version !== version)
    throw new Error(`${nome}: manifest.json (${manifesto.version}) ≠ versão do conector (${version}).`);

  const saida = join(RAIZ, "dist-mcpb", nome);
  rmSync(saida, { recursive: true, force: true });
  mkdirSync(join(saida, "server"), { recursive: true });
  const arquivosServidor = python ? servidorPython(pasta, saida) : await servidorNode(pasta, saida);

  const arquivo = join(RAIZ, "dist-mcpb", `${nome}-${version}.mcpb`);
  const conteudo = {
    "manifest.json": readFileSync(join(pasta, "manifest.json")),
    LICENSE: readFileSync(join(RAIZ, "LICENSE")),
  };
  for (const f of arquivosServidor) conteudo[f] = readFileSync(join(saida, f));
  writeFileSync(arquivo, zipar(conteudo));

  const ferramentas = await testarFumaca(nome, manifesto, saida);
  console.error(`${arquivo} (${ferramentas} ferramentas)`);
}

const pedidos = process.argv.slice(2);
const alvos = pedidos.length > 0 ? pedidos : Object.keys(CONECTORES);

for (const nome of alvos) {
  if (!(nome in CONECTORES)) {
    throw new Error(`Conector sem extensão .mcpb: ${nome}`);
  }
}

await Promise.all(alvos.map((nome) => empacotar(nome)));
