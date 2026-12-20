// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Gera docs/INTERFACES.md, a referência das interfaces externas: ferramentas MCP de cada
 * conector (lidas do tools/list real, com toda a escrita ligada), rotas HTTP e variáveis de
 * ambiente (de .env.example). Precisa do build (npm run build).
 *
 *   node scripts/gerar-interfaces.mjs            # regrava o arquivo
 *   node scripts/gerar-interfaces.mjs --conferir # falha se o arquivo estiver desatualizado
 */

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const SAIDA = join(RAIZ, "docs/INTERFACES.md");

async function listar(server) {
  const client = new Client({ name: "interfaces", version: "0" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  const { tools } = await client.listTools();
  await client.close();
  return tools.map((t) => {
    const props = t.inputSchema?.properties ?? {};
    const obrigatorios = new Set(t.inputSchema?.required ?? []);
    return {
      nome: t.name,
      escrita: t.annotations?.readOnlyHint === false,
      params: Object.keys(props).map((p) => (obrigatorios.has(p) ? p : `${p}?`)),
    };
  });
}

async function ferramentasNode() {
  const base = { MCP_TIMEOUT_MS: "1000" };
  const erp = await import(pathToFileURL(join(RAIZ, "connectors/superlogica-erp/dist/config.js")).href);
  const erpServer = await import(pathToFileURL(join(RAIZ, "connectors/superlogica-erp/dist/server.js")).href);
  const google = await import(pathToFileURL(join(RAIZ, "connectors/google-contatos/dist/config.js")).href);
  const googleServer = await import(pathToFileURL(join(RAIZ, "connectors/google-contatos/dist/server.js")).href);
  const scaza = await import(pathToFileURL(join(RAIZ, "connectors/scaza/dist/config.js")).href);
  const scazaServer = await import(pathToFileURL(join(RAIZ, "connectors/scaza/dist/server.js")).href);
  const erpCfg = erp.loadErpConfig({
    ...base,
    SUPERLOGICA_APP_TOKEN: "x",
    SUPERLOGICA_ACCESS_TOKEN: "x",
    SUPERLOGICA_ESCRITA: "1,financeiro",
    SUPERLOGICA_ESCRITA_FINANCEIRA: "1",
    SUPERLOGICA_ESCRITA_ACCESS_TOKEN: "x",
  });
  const googleCfg = google.loadGoogleConfig({
    ...base,
    GOOGLE_CLIENT_ID: "x",
    GOOGLE_CLIENT_SECRET: "x",
    GOOGLE_REFRESH_TOKEN: "x",
    GOOGLE_CONTATOS_ESCRITA: "true",
  });
  const silencio = { registrar() {} };
  return {
    "superlogica-erp": await listar(erpServer.createErpServer(erpCfg, undefined, { escrita: { auditoria: silencio } })),
    "google-contatos": await listar(googleServer.createGoogleServer(googleCfg, undefined, silencio)),
    scaza: await listar(
      scazaServer.createScazaServer(scaza.loadScazaConfig({ ...base, SCAZA_USUARIO: "x", SCAZA_SENHA: "x" })),
    ),
  };
}

/** Ferramentas do MCP Python: funções públicas dos módulos ferramentas_*.py. */
function ferramentasWhatsapp() {
  const pasta = join(RAIZ, "connectors/whatsapp/mcp");
  const out = [];
  for (const f of readdirSync(pasta)
    .filter((x) => /^ferramentas_.*\.py$/.test(x))
    .sort((a, b) => a.localeCompare(b))) {
    for (const [, nome, args] of readFileSync(join(pasta, f), "utf8").matchAll(/^def ([a-z]\w*)\(([^)]*)\)/gm)) {
      const params = args
        .split(",")
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p) => (p.includes("=") ? `${p.split(":")[0].trim()}?` : p.split(":")[0].trim()));
      out.push({ nome, escrita: false, params });
    }
  }
  return out.sort((a, b) => a.nome.localeCompare(b.nome));
}

function variaveis() {
  const linhas = [];
  let grupo = "";
  for (const l of readFileSync(join(RAIZ, ".env.example"), "utf8").split("\n")) {
    const g = /^# --- ([^:(.]+)/.exec(l);
    if (g) grupo = g[1].trim();
    const v = /^#? ?([A-Z][A-Z0-9_]+)=(.*)$/.exec(l);
    if (v)
      linhas.push(`| \`${v[1]}\` | ${grupo} | ${l.startsWith("#") ? "não" : "sim"} | ${v[2] ? `\`${v[2]}\`` : "-"} |`);
  }
  return linhas;
}

const tabela = (tools) => [
  "| Ferramenta | Modo | Parâmetros (`?` = opcional) |",
  "| :---- | :---- | :---- |",
  ...tools.map(
    (t) =>
      `| \`${t.nome}\` | ${t.escrita ? "escrita" : "leitura"} | ${t.params.map((p) => `\`${p}\``).join(", ") || "-"} |`,
  ),
];

const node = await ferramentasNode();
const conectores = { ...node, whatsapp: ferramentasWhatsapp() };
const md = [
  "# Interfaces externas",
  "",
  "<!-- Gerado por scripts/gerar-interfaces.mjs (npm run interfaces). Não edite à mão. -->",
  "",
  "Referência das interfaces de cada conector: ferramentas MCP, rotas HTTP e variáveis de ambiente.",
  "",
  "- **Saída:** toda resposta é JSON compacto, passa pela máscara LGPD (CPF/CNPJ, RG, dados bancários, segredos) e é cortada em registros inteiros acima de `MCP_MAX_RESPONSE_CHARS`; erros voltam com `isError`.",
  "- **Escrita:** desligada por padrão. Sem `confirmar`, devolve a prévia e um `idPrevia`; grava só com `confirmar: true` e esse `idPrevia`.",
  "- **WhatsApp:** `transcrever_audios` só existe com `WA_TRANSCRICAO_URL`; nenhuma ferramenta envia mensagens.",
  "",
  "## Ferramentas MCP",
  "",
  ...Object.entries(conectores).flatMap(([nome, tools]) => [`### ${nome} (${tools.length})`, "", ...tabela(tools), ""]),
  "## Rotas HTTP",
  "",
  "| Rota | Método | Conector | Uso |",
  "| :---- | :---- | :---- | :---- |",
  "| `/mcp` | `POST` | Node (`MCP_TRANSPORTE=http`) | MCP Streamable HTTP sem estado; com OAuth exige `Authorization: Bearer <JWT>` |",
  "| `/healthz` | `GET` | Node | Saúde do container, sem autenticação |",
  "| `/.well-known/oauth-protected-resource` | `GET` | Node e WhatsApp, com OAuth | Metadados do recurso protegido (RFC 9728) |",
  "| `/mcp` ou `/<WA_MCP_TOKEN>/mcp` | `POST` | WhatsApp | MCP Streamable HTTP; `/mcp` só com OAuth |",
  "",
  "## Variáveis de ambiente",
  "",
  "Comentários e exemplos em [`.env.example`](../.env.example); detalhes no README de cada conector e em [DOCKER.md](../DOCKER.md).",
  "",
  "| Variável | Grupo | Obrigatória | Exemplo ou padrão |",
  "| :---- | :---- | :---- | :---- |",
  ...variaveis(),
  "",
].join("\n");

if (process.argv.includes("--conferir")) {
  if (readFileSync(SAIDA, "utf8") !== md) {
    console.error("docs/INTERFACES.md desatualizado: rode npm run interfaces.");
    process.exit(1);
  }
} else {
  writeFileSync(SAIDA, md);
  console.error(`docs/INTERFACES.md: ${Object.values(conectores).flat().length} ferramentas`);
}
