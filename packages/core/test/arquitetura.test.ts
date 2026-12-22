// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Regras de arquitetura verificadas sobre os arquivos versionados (git ls-files):
 * cabeçalhos de licença, isolamento entre pacotes, escrita só em escrita/, Dockerfiles,
 * anti-vazamento de segredos e links relativos dos .md.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

const arquivos = execFileSync("git", ["ls-files", "-z"], { cwd: RAIZ, maxBuffer: 64 * 1024 * 1024 })
  .toString("utf8")
  .split("\0")
  .filter((f) => f && existsSync(join(RAIZ, f)));

const ler = (f: string) => readFileSync(join(RAIZ, f), "utf8");
const eTeste = (f: string) => /\.test\.[cm]?[jt]s$/.test(f) || /(^|\/)test_[^/]+\.py$/.test(f) || /_test\.go$/.test(f);

describe("cabeçalho SPDX", () => {
  const codigo = arquivos.filter((f) => /\.(ts|py|go|sh)$/.test(f));

  it("há arquivos de código para verificar", () => {
    expect(codigo.length).toBeGreaterThan(30);
  });

  // REUSE-IgnoreStart
  it("todo .ts, .py, .go e .sh tem SPDX-License-Identifier: AGPL-3.0-only na linha 1 (ou na 2, depois de um shebang)", () => {
    // REUSE-IgnoreEnd
    const sem = codigo.filter((f) => {
      const linhas = ler(f).split("\n");
      const primeira = linhas[0].startsWith("#!") ? linhas[1] : linhas[0];
      // REUSE-IgnoreStart
      return !/^(\/\/|#) SPDX-License-Identifier: AGPL-3\.0-only\s*$/.test(primeira ?? "");
      // REUSE-IgnoreEnd
    });
    expect(sem).toEqual([]);
  });

  it("todo .ts, .py, .go, .sh e .mjs tem a linha de copyright logo depois do SPDX", () => {
    const sem = [...codigo, ...arquivos.filter((f) => /\.mjs$/.test(f))].filter((f) => {
      const linhas = ler(f).split("\n");
      const base = linhas[0].startsWith("#!") ? 1 : 0;
      const spdx = linhas.findIndex((l, i) => i >= base && /SPDX-License-Identifier/.test(l));
      return !/^(\/\/|#) Copyright \(C\) \d{4}\b.+/.test(linhas[spdx + 1] ?? "");
    });
    expect(sem).toEqual([]);
  });
});

describe("isolamento de imports", () => {
  const importsDe = (prefixo: string) =>
    arquivos
      .filter((f) => f.startsWith(prefixo) && /\.ts$/.test(f))
      .flatMap((f) =>
        [...ler(f).matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)].map((m) => ({ arquivo: f, alvo: m[1] })),
      );

  it("packages/core/src não importa nada de connectors/", () => {
    const ruins = importsDe("packages/core/src/").filter(
      (i) => /connectors\//.test(i.alvo) || /^@mcp-imobiliarias\/(?!core)/.test(i.alvo),
    );
    expect(ruins).toEqual([]);
  });

  it("google-contatos/src não importa superlogica-erp (e vice-versa)", () => {
    const googleRuim = importsDe("connectors/google-contatos/src/").filter((i) => /superlogica-erp/.test(i.alvo));
    const erpRuim = importsDe("connectors/superlogica-erp/src/").filter((i) => /google-contatos/.test(i.alvo));
    expect([...googleRuim, ...erpRuim]).toEqual([]);
  });

  it("nenhum conector importa o código de outro conector por caminho relativo", () => {
    const ruins = importsDe("connectors/").filter((i) => {
      if (!i.alvo.startsWith(".")) return false;
      const dono = i.arquivo.split("/")[1];
      const destino = resolve(RAIZ, dirname(i.arquivo), i.alvo).replace(`${RAIZ}/`, "");
      return destino.startsWith("connectors/") && destino.split("/")[1] !== dono;
    });
    expect(ruins).toEqual([]);
  });
});

describe("escrita HTTP só em escrita/", () => {
  const fontes = arquivos.filter((f) => /^(connectors\/[^/]+|packages\/core)\/src\/.*\.ts$/.test(f) && !eTeste(f));
  const VERBO = /\bmethod\s*:\s*["'`](POST|PUT|PATCH|DELETE)["'`]/i;
  /** Únicas chamadas fora de escrita/: troca de token OAuth do Google, em URL fixa. */
  const OAUTH = ["connectors/google-contatos/src/client.ts", "connectors/google-contatos/src/auth.ts"];

  it("nenhum método de escrita fora de escrita/, exceto a troca de token OAuth", () => {
    const ruins = fontes.filter(
      (f) => !f.includes("/escrita/") && !OAUTH.includes(f) && f !== SCAZA && VERBO.test(ler(f)),
    );
    expect(ruins).toEqual([]);
  });

  /** ADR 0005: a Scaza só oferece login, débitos e inconsistências por POST, em rotas fixas. */
  const SCAZA = "connectors/scaza/src/client.ts";

  it("a exceção da Scaza só faz POST nas três rotas fixas", () => {
    const texto = ler(SCAZA);
    expect(texto).toContain('ROTAS_POST = ["/logar", "/consultar-debitos", "/obter-inconsistencias"] as const');
    expect(texto.match(/\bmethod\s*:\s*["'`]POST["'`]/g)?.length).toBe(1);
    expect(texto).not.toMatch(/\bmethod\s*:\s*["'`](PUT|PATCH|DELETE)["'`]/i);
    expect(texto).toContain("if (!ROTAS_POST.includes(rota))");
    expect(texto).toContain('redirect: "error"');
  });

  it("as exceções de OAuth só falam com a URL fixa do Google", () => {
    for (const f of OAUTH) {
      const texto = ler(f);
      expect(texto).toContain("https://oauth2.googleapis.com/token");
      const urls = [...texto.matchAll(/fetch(?:Impl)?\(\s*([^,)]+)/g)].map((m) => m[1].trim());
      for (const u of urls) expect(u).toMatch(/TOKEN_URL|"https:\/\/oauth2\.googleapis\.com\/token"/);
    }
  });

  it("o núcleo não exporta outro caminho de requisição além de getJson", () => {
    const http = ler("packages/core/src/http.ts");
    expect(http).toContain('method: "GET"');
    expect(http).toContain('redirect: "error"');
    expect(VERBO.test(http)).toBe(false);
  });
});

describe("hardening dos Dockerfiles", () => {
  const DOCKERFILES = [
    "docker/node.Dockerfile",
    "docker/whisper.Dockerfile",
    "connectors/whatsapp/bridge/Dockerfile",
    "connectors/whatsapp/mcp/Dockerfile",
  ];
  const instrucoes = (f: string) =>
    ler(f)
      .replace(/\\\n/g, " ")
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"));

  it.each(DOCKERFILES)("%s: todo FROM de imagem externa fixado por @sha256", (f) => {
    const estagios = new Set<string>();
    for (const l of instrucoes(f)) {
      const m = /^FROM\s+(?:--\S+\s+)*(\S+)(?:\s+AS\s+(\S+))?/i.exec(l);
      if (!m) continue;
      if (!estagios.has(m[1])) expect(m[1], `${f}: ${l}`).toMatch(/@sha256:[0-9a-f]{64}$/);
      if (m[2]) estagios.add(m[2]);
    }
  });

  it.each(DOCKERFILES)("%s: roda sem root", (f) => {
    const linhas = instrucoes(f);
    const users = linhas.filter((l) => /^USER\s/i.test(l)).map((l) => l.split(/\s+/)[1]);
    const ultimoFrom = [...linhas].reverse().find((l) => /^FROM\s/i.test(l)) ?? "";
    const imagemNonroot = /:nonroot(@|\s|$)/.test(ultimoFrom);
    if (users.length > 0) {
      expect(users[users.length - 1]).not.toMatch(/^(root|0)(:|$)/);
    } else {
      expect(imagemNonroot, `${f}: sem USER e a imagem final não é :nonroot`).toBe(true);
    }
  });

  it.each(DOCKERFILES)("%s: imagens base em tag estável (sem alpha, beta, rc)", (f) => {
    for (const l of instrucoes(f).filter((x) => /^FROM\s/i.test(x))) {
      const tag = /:([^@\s]+)@/.exec(l)?.[1] ?? "";
      expect(tag, `${f}: ${l}`).not.toMatch(/(alpha|beta|rc|\d(a|b)\d)/i);
    }
  });

  it.each(DOCKERFILES)("%s: tem HEALTHCHECK, com intervalo e timeout, sem curl", (f) => {
    const checks = instrucoes(f).filter((l) => /^HEALTHCHECK\s/i.test(l));
    expect(checks, `${f}: sem HEALTHCHECK`).toHaveLength(1);
    expect(checks[0]).toMatch(/--interval=\S+/);
    expect(checks[0]).toMatch(/--timeout=\S+/);
    expect(checks[0]).not.toMatch(/\bcurl\b/);
  });

  it("a imagem final do Python aplica as correções do Debian e limpa o cache do APT", () => {
    const run = instrucoes("connectors/whatsapp/mcp/Dockerfile").join("\n");
    expect(run).toContain("apt-get upgrade -y --no-install-recommends");
    expect(run).toContain("rm -rf /var/lib/apt/lists/*");
  });

  it("a imagem final do Python não leva pip, setuptools, wheel nem ensurepip, e o build confere", () => {
    const run = instrucoes("connectors/whatsapp/mcp/Dockerfile").join("\n");
    expect(run).toContain("pip uninstall -y pip setuptools wheel");
    expect(run).toMatch(/rm -rf [^\n]*ensurepip/);
    expect(run).toMatch(/'pip', 'setuptools'[^\n]*find_spec[^\n]*assert not/);
    const pins = ler("connectors/whatsapp/mcp/requirements.txt");
    expect(pins).not.toMatch(/^setuptools==/m);
  });

  it("a imagem final do Node aplica as correções do Alpine e não leva o npm", () => {
    const linhas = instrucoes("docker/node.Dockerfile");
    const inicio = linhas.map((l) => /^FROM\s/i.test(l)).lastIndexOf(true);
    const final = linhas.slice(inicio).join("\n");
    expect(final).toContain("apk upgrade --no-cache");
    expect(final).toMatch(/rm -rf \/usr\/local\/lib\/node_modules\/npm/);
  });

  it("mínimos da varredura: tar, glob e minimatch no lockfile", () => {
    const lock = JSON.parse(ler("package-lock.json")) as { packages: Record<string, { version?: string }> };
    const minimos: Record<string, number[]> = { tar: [8, 0, 2], glob: [14, 0, 6], minimatch: [11, 0, 8] };
    const abaixo = (v: string, m: number[]) => {
      const p = v.split(".").map(Number);
      for (let i = 0; i < 3; i++) if (p[i] !== m[i]) return p[i] < m[i];
      return false;
    };
    for (const [caminho, { version }] of Object.entries(lock.packages)) {
      const nome = caminho.split("node_modules/").pop()!;
      if (version && minimos[nome]) expect(abaixo(version, minimos[nome]), `${caminho}@${version}`).toBe(false);
    }
  });

  it.each(DOCKERFILES)("%s: sem credenciais em ENV/ARG", (f) => {
    const ruins = instrucoes(f).filter(
      (l) =>
        /^(ENV|ARG)\s/i.test(l) && /(TOKEN|SECRET|PASSWORD|PASSWD|SENHA|API_?KEY|PRIVATE_?KEY|CREDENTIAL)/i.test(l),
    );
    expect(ruins).toEqual([]);
  });
});

describe("anti-vazamento nos arquivos versionados", () => {
  const BINARIOS = /\.(png|jpe?g|gif|ico|pdf|woff2?|zip|gz)$/i;
  const GERADOS = /(^|\/)(package-lock\.json|go\.sum|requirements[^/]*\.txt)$/;
  const analisaveis = arquivos.filter(
    (f) => !eTeste(f) && f !== "test-utils/fixtures-seguranca.json" && !BINARIOS.test(f) && !GERADOS.test(f),
  );

  it("não versiona .env (exceto .env.example) nem bancos de dados", () => {
    const ruins = arquivos.filter((f) => /(^|\/)\.env(\..+)?$/.test(f) && !f.endsWith(".env.example"));
    const bancos = arquivos.filter((f) => /\.(db|sqlite3?)(-wal|-shm)?$/i.test(f));
    expect([...ruins, ...bancos]).toEqual([]);
  });

  const PADROES: Array<[string, RegExp]> = [
    ["chave privada", /-----BEGIN [A-Z ]*PRIVATE KEY/],
    ["chave do Google", /AIza[0-9A-Za-z_-]{20,}/],
    ["token OAuth do Google", /ya29\.[0-9A-Za-z_-]{20,}/],
    ["token do GitHub", /gh[pousr]_[0-9A-Za-z]{20,}/],
  ];
  it.each(PADROES)("não há %s", (_nome, re) => {
    expect(analisaveis.filter((f) => re.test(ler(f)))).toEqual([]);
  });

  it("não há IPs reais: só loopback, 0.0.0.0 e os blocos de documentação RFC 5737", () => {
    const permitido = /^(127\.0\.0\.1|0\.0\.0\.0|192\.0\.2\.\d+|198\.51\.100\.\d+|203\.0\.113\.\d+)$/;
    const achados: string[] = [];
    for (const f of analisaveis) {
      for (const m of ler(f).matchAll(/(?<![\d.])(\d{1,3}(?:\.\d{1,3}){3})(?![\d.]|\.\d)/g)) {
        const partes = m[1].split(".").map(Number);
        if (partes.some((p) => p > 255)) continue;
        if (!permitido.test(m[1])) achados.push(`${f}: ${m[1]}`);
      }
    }
    expect(achados).toEqual([]);
  });
});

describe("links relativos nos .md", () => {
  it("todo link local aponta para um arquivo ou pasta que existe", () => {
    const quebrados: string[] = [];
    for (const f of arquivos.filter((x) => x.endsWith(".md"))) {
      const semCodigo = ler(f)
        .replace(/```[\s\S]*?```/g, "")
        .replace(/`[^`\n]*`/g, "");
      for (const m of semCodigo.matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)) {
        const alvo = m[1];
        if (/^([a-z][a-z0-9+.-]*:|#|\/\/)/i.test(alvo)) continue;
        const caminho = decodeURI(alvo.split("#")[0].split("?")[0]);
        if (!caminho || caminho.startsWith("/")) continue;
        if (!existsSync(resolve(RAIZ, dirname(f), caminho))) quebrados.push(`${f} -> ${alvo}`);
      }
    }
    expect(quebrados).toEqual([]);
  });
});

describe("VEX (OpenVEX)", () => {
  const vex = JSON.parse(ler(".openvex.json")) as {
    "@context": string;
    author: string;
    version: number;
    statements: {
      vulnerability: { name: string };
      products: unknown[];
      status: string;
      justification?: string;
      impact_statement?: string;
    }[];
  };
  const justificativas = [
    "component_not_present",
    "vulnerable_code_not_present",
    "vulnerable_code_not_in_execute_path",
    "vulnerable_code_cannot_be_controlled_by_adversary",
    "inline_mitigations_already_exist",
  ];

  it("é um documento OpenVEX válido", () => {
    expect(vex["@context"]).toMatch(/^https:\/\/openvex\.dev\/ns\/v0\./);
    expect(vex.author).toBeTruthy();
    expect(vex.version).toBeGreaterThanOrEqual(1);
    expect(Array.isArray(vex.statements)).toBe(true);
  });

  it("toda declaração not_affected tem justificativa e a evidência (impact_statement)", () => {
    for (const d of vex.statements) {
      expect(d.vulnerability.name).toBeTruthy();
      expect(d.products.length).toBeGreaterThan(0);
      expect(["not_affected", "affected", "fixed", "under_investigation"]).toContain(d.status);
      if (d.status === "not_affected") {
        expect(justificativas).toContain(d.justification);
        expect(d.impact_statement?.length ?? 0).toBeGreaterThan(20);
      }
    }
  });

  it("a release publica o VEX", () => {
    expect(ler(".github/workflows/release.yml")).toContain("dist-mcpb/openvex.json");
  });

  it("a release anexa a proveniência SLSA (.intoto.jsonl) e só publica o rascunho no fim", () => {
    const wf = ler(".github/workflows/release.yml");
    expect(
      wf.match(/provenance-name: \$\{\{ needs\.release-please\.outputs\.\w+_tag \}\}\.intoto\.jsonl/g)?.length,
    ).toBe(4);
    expect(wf.match(/dist-mcpb\/\*\.intoto\.jsonl/g)?.length).toBe(4);
    for (const c of ["erp", "google", "scaza", "whatsapp"]) {
      expect(wf).toMatch(
        new RegExp(`publicar-${c}:\\n(?:.*\\n)*?    needs: \\[release-please, imagens-${c}, anexar-${c}\\]`),
      );
    }
    expect(wf).not.toMatch(/gh release create/);
    const cfg = JSON.parse(ler("release-please-config.json"));
    expect(cfg.draft).toBe(true);
    expect(cfg["force-tag-creation"]).toBe(true);
  });
});

// Trecho de um job (de "  nome:" até o próximo job) num workflow do GitHub Actions.
const job = (wf: string, nome: string) => {
  const ini = wf.indexOf(`\n  ${nome}:\n`);
  expect(ini, `job ${nome}`).toBeGreaterThan(-1);
  const resto = wf.slice(ini + 1);
  const fim = resto.slice(1).search(/\n {2}[a-z][\w-]*:\n/);
  return fim === -1 ? resto : resto.slice(0, fim + 1);
};

describe("SLSA Build Level 3: quem compila não assina", () => {
  const release = ler(".github/workflows/release.yml");
  const docker = ler(".github/workflows/docker.yml");
  const gerador = /uses: slsa-framework\/slsa-github-generator\/\.github\/workflows\/(\w+)\.yml@v\d+\.\d+\.\d+ /;

  it.each(["erp", "google", "scaza", "whatsapp"])(
    "release: mcpb-%s só lê; proveniência e atestado ficam em jobs separados",
    (c) => {
      const build = job(release, `mcpb-${c}`);
      expect(build).toMatch(/permissions:\n {6}contents: read\n {4}outputs:/);
      expect(build).not.toMatch(/id-token|attestations|attest-build-provenance/);
      expect(job(release, `proveniencia-${c}`).match(gerador)?.[1]).toBe("generator_generic_slsa3");
      expect(job(release, `anexar-${c}`)).toMatch(/base64 -d \| sha256sum -c --strict/);
    },
  );

  it("release: a ponte Go é compilada no mcpb-whatsapp (o builder_go_slsa3 não lê repositório SHA-256)", () => {
    expect(release).not.toMatch(/workflows\/builder_go_slsa3\.yml/);
    const build = job(release, "mcpb-whatsapp");
    expect(build).toContain('CGO_ENABLED=0 GOOS=$os GOARCH=$arch go build -trimpath -ldflags="-s -w"');
    const alvos =
      build
        .match(/for alvo in ([^;]+);/)?.[1]
        .trim()
        .split(" ") ?? [];
    expect(alvos).toEqual(["darwin/arm64", "darwin/amd64", "windows/amd64", "linux/amd64", "linux/arm64"]);
    expect(build).toMatch(
      /actions\/setup-go@[0-9a-f]{40} # v[\d.]+\n {8}with:\n {10}go-version-file: [^\n]+\n {10}cache: false\n/,
    );
    expect(build).toContain("sha256sum *.mcpb wa-bridge-*");
  });

  it("docker: o job image não assina; a proveniência sai do generator_container_slsa3", () => {
    expect(job(docker, "image")).not.toMatch(/id-token|attestations|attest-build-provenance/);
    expect(job(docker, "proveniencia").match(gerador)?.[1]).toBe("generator_container_slsa3");
    expect(job(docker, "atestado")).toContain("actions/attest-build-provenance@");
  });

  it("release: quem chama o docker.yml concede as permissões de todos os jobs dele", () => {
    for (const c of ["erp", "google", "scaza", "whatsapp"]) {
      const chamador = job(release, `imagens-${c}`);
      for (const p of [
        "packages: write",
        "id-token: write",
        "attestations: write",
        "actions: read",
        "security-events: write",
      ]) {
        expect(chamador).toContain(p);
      }
    }
  });
});
