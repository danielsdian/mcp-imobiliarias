// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias

import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { delimiter, join, resolve } from "node:path";
import { z } from "zod";
import { GoogleContactsClient } from "../connectors/google-contatos/dist/client.js";
import { GoogleContactsWriter } from "../connectors/google-contatos/dist/escrita/contatos.js";
import { googleContactsTools } from "../connectors/google-contatos/dist/tools.js";
import { SuperlogicaClient } from "../connectors/superlogica-erp/dist/client.js";
import { loadErpConfig } from "../connectors/superlogica-erp/dist/config.js";
import { SuperlogicaEscritaClient } from "../connectors/superlogica-erp/dist/escrita/cliente.js";
import { ferramentasEscrita } from "../connectors/superlogica-erp/dist/escrita/ferramentas.js";
import { relatorioTools } from "../connectors/superlogica-erp/dist/relatorios.js";
import { resumoTools } from "../connectors/superlogica-erp/dist/resumos.js";
import { superlogicaTools } from "../connectors/superlogica-erp/dist/tools.js";
import { enxugarFerramenta } from "../packages/core/dist/server.js";
import { READ_ONLY_ANNOTATIONS } from "../packages/core/dist/tool.js";

function serializarTool(tool) {
  return enxugarFerramenta({
    name: tool.name,
    title: tool.title,
    description: tool.description,
    inputSchema: z.toJSONSchema(z.object(tool.inputShape)),
    ...(tool.outputShape ? { outputSchema: z.toJSONSchema(z.object(tool.outputShape)) } : {}),
    annotations: {
      ...(tool.annotations ?? READ_ONLY_ANNOTATIONS),
      openWorldHint: true,
    },
  });
}

function exportarErp(incluirEscrita) {
  const config = loadErpConfig({
    SUPERLOGICA_APP_TOKEN: "exportacao-tdqs",
    SUPERLOGICA_ACCESS_TOKEN: "exportacao-tdqs",
    ...(incluirEscrita
      ? {
          SUPERLOGICA_ESCRITA: "1,financeiro",
          SUPERLOGICA_ESCRITA_FINANCEIRA: "1",
        }
      : {}),
  });

  const leitura = new SuperlogicaClient(config);
  const escritaCfg = config.escrita;
  const escrita =
    escritaCfg && escritaCfg.operacoes.length > 0
      ? ferramentasEscrita({
          config: escritaCfg,
          leitura,
          escrita: new SuperlogicaEscritaClient({
            baseUrl: config.baseUrl,
            appToken: escritaCfg.appToken,
            accessToken: escritaCfg.accessToken,
            timeoutMs: config.timeoutMs,
          }),
        })
      : [];

  return [
    ...superlogicaTools(leitura),
    ...resumoTools(leitura, config.baseUrl),
    ...relatorioTools(leitura),
    ...escrita,
  ].map(serializarTool);
}

function exportarGoogle(incluirEscrita) {
  const client = new GoogleContactsClient({
    clientId: "exportacao-tdqs",
    clientSecret: "exportacao-tdqs",
    refreshToken: "exportacao-tdqs",
    timeoutMs: 10_000,
  });
  const escrita = incluirEscrita ? new GoogleContactsWriter(client, 10_000) : undefined;

  return googleContactsTools(client, escrita).map(serializarTool);
}

function resolverExecutavelWhatsapp() {
  const nomeUv = process.platform === "win32" ? "uv.exe" : "uv";
  const dirsPath = (process.env.PATH ?? "").split(delimiter).filter(Boolean);

  const candidatosUv = [
    ...dirsPath.map((dir) => join(dir, nomeUv)),
    ...(process.platform === "win32"
      ? [
          process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, "Microsoft", "WinGet", "Links", "uv.exe") : "",
          process.env.USERPROFILE ? join(process.env.USERPROFILE, ".local", "bin", "uv.exe") : "",
          process.env.USERPROFILE ? join(process.env.USERPROFILE, "scoop", "shims", "uv.exe") : "",
          process.env.USERPROFILE ? join(process.env.USERPROFILE, ".cargo", "bin", "uv.exe") : "",
          String.raw`C:\Program Files\uv\uv.exe`,
        ]
      : ["/usr/local/bin/uv", "/usr/bin/uv", process.env.HOME ? join(process.env.HOME, ".local", "bin", "uv") : ""]),
  ];

  for (const caminho of candidatosUv) {
    if (caminho && existsSync(caminho)) {
      return { comando: resolve(caminho), tipo: "uv" };
    }
  }

  const pythonVenv =
    process.platform === "win32"
      ? resolve("connectors", "whatsapp", "mcp", ".venv", "Scripts", "python.exe")
      : resolve("connectors", "whatsapp", "mcp", ".venv", "bin", "python");

  if (existsSync(pythonVenv)) {
    return { comando: pythonVenv, tipo: "python" };
  }

  throw new Error(
    "Não foi possível localizar o 'uv' no PATH nem uma '.venv' em connectors/whatsapp/mcp. Instale o uv ou crie a venv do conector.",
  );
}

function construirAmbienteWhatsapp(incluirEscrita) {
  const pathEstatico =
    process.platform === "win32" ? String.raw`C:\Windows\System32;C:\Windows` : "/usr/local/bin:/usr/bin:/bin";

  return {
    PATH: pathEstatico,
    ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}),
    ...(process.env.USERPROFILE ? { USERPROFILE: process.env.USERPROFILE } : {}),
    ...(process.env.LOCALAPPDATA ? { LOCALAPPDATA: process.env.LOCALAPPDATA } : {}),
    ...(process.env.HOME ? { HOME: process.env.HOME } : {}),
    WA_MCP_TOKEN: "exportacao-tdqs-".repeat(3),
    ...(incluirEscrita ? { WA_TRANSCRICAO_URL: "http://localhost:8080/v1/audio/transcriptions" } : {}),
  };
}

function exportarWhatsapp(incluirEscrita) {
  const py = [
    "import asyncio, json",
    "from server import mcp",
    "tools = asyncio.run(mcp.list_tools())",
    "print(json.dumps([t.model_dump(by_alias=True, exclude_none=True) for t in tools], ensure_ascii=False))",
  ].join("; ");

  const { comando, tipo } = resolverExecutavelWhatsapp();
  const stdout =
    tipo === "uv"
      ? execFileSync(comando, ["run", "--directory", "connectors/whatsapp/mcp", "python", "-c", py], {
          encoding: "utf-8",
          env: construirAmbienteWhatsapp(incluirEscrita),
        })
      : execFileSync(comando, ["-c", py], {
          cwd: resolve("connectors", "whatsapp", "mcp"),
          encoding: "utf-8",
          env: construirAmbienteWhatsapp(incluirEscrita),
        });

  return JSON.parse(stdout).map((tool) => enxugarFerramenta(tool));
}

function gerarRelatorioMarkdown(conector, tools, incluirEscrita) {
  const linhas = [
    `# Relatório de Ferramentas — ${conector}`,
    "",
    `- **Modo:** ${incluirEscrita ? "Leitura + Escrita" : "Somente Leitura"}`,
    `- **Total de ferramentas:** ${tools.length}`,
    "",
    "| Ferramenta | Modo | Descrição |",
    "| --- | --- | --- |",
  ];

  for (const tool of tools) {
    const somenteLeitura = tool.annotations?.readOnlyHint !== false;
    const modo = somenteLeitura ? "Leitura" : "Escrita";
    const desc = (tool.description ?? "").replace(/\s+/g, " ").replace(/\\/g, "\\\\").replace(/\|/g, "\\|");
    linhas.push(`| \`${tool.name}\` | ${modo} | ${desc} |`);
  }

  return `${linhas.join("\n")}\n`;
}

function main() {
  const args = process.argv.slice(2);
  const conectorArg = args.find((a) => !a.startsWith("--") && !a.endsWith(".json") && !a.endsWith(".md")) ?? "todos";
  const incluirEscrita = args.includes("--com-escrita");
  const gerarMarkdown = args.includes("--relatorio");
  const arquivoSaidaCustom = args.find((a) => a.endsWith(".json") || a.endsWith(".md"));

  const exportadores = {
    "superlogica-erp": exportarErp,
    "google-contatos": exportarGoogle,
    whatsapp: exportarWhatsapp,
  };

  const alvos = conectorArg === "todos" ? Object.keys(exportadores) : [conectorArg];

  for (const conector of alvos) {
    const fn = exportadores[conector];
    if (!fn) {
      console.error(`Conector inválido: ${conector}. Use: todos, ${Object.keys(exportadores).join(", ")}`);
      process.exit(1);
    }

    const tools = fn(incluirEscrita);

    if (!arquivoSaidaCustom?.endsWith(".md")) {
      const arquivoJson = alvos.length === 1 && arquivoSaidaCustom ? arquivoSaidaCustom : `tools-${conector}.json`;
      writeFileSync(arquivoJson, `${JSON.stringify(tools, null, 2)}\n`, "utf-8");
      console.log(`Exportadas ${tools.length} ferramentas de ${conector} para ${arquivoJson}`);
    }

    if (gerarMarkdown || arquivoSaidaCustom?.endsWith(".md")) {
      const arquivoMd =
        alvos.length === 1 && arquivoSaidaCustom?.endsWith(".md")
          ? arquivoSaidaCustom
          : `relatorio-tools-${conector}.md`;
      writeFileSync(arquivoMd, gerarRelatorioMarkdown(conector, tools, incluirEscrita), "utf-8");
      console.log(`Relatório Markdown de ${conector} gerado em ${arquivoMd}`);
    }
  }
}

main();
