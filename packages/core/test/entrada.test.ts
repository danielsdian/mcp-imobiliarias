// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const runStdio = vi.fn();
const escutar = vi.fn();
vi.mock("../src/stdio.js", () => ({ runStdio }));
vi.mock("../src/http-server.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/http-server.js")>()),
  escutar,
}));

const { iniciar } = await import("../src/entrada.js");

const servidorFalso = (porta = 4321) => ({
  address: () => ({ port: porta }),
  close: vi.fn((cb: () => void) => cb()),
});

let err: ReturnType<typeof vi.spyOn>;
let exit: ReturnType<typeof vi.spyOn>;
let once: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  runStdio.mockReset();
  escutar.mockReset();
  err = vi.spyOn(console, "error").mockImplementation(() => undefined);
  exit = vi.spyOn(process, "exit").mockImplementation(((codigo: number) => {
    throw new Error(`exit ${codigo}`);
  }) as never);
  once = vi.spyOn(process, "once").mockImplementation((() => process) as never);
});
afterEach(() => vi.restoreAllMocks());

const preparar = () => ({ criar: vi.fn(() => ({}) as never), summary: "2 ferramentas" });
const esperar = () => new Promise((r) => setTimeout(r, 10));

describe("iniciar", () => {
  it("transporte inválido sai com código 1 antes de preparar o servidor", () => {
    const p = vi.fn(preparar);
    expect(() => iniciar("conector-teste", p, { MCP_TRANSPORTE: "sse" })).toThrow("exit 1");
    expect(err).toHaveBeenCalledWith(expect.stringContaining("[conector-teste] Erro de configuração: MCP_TRANSPORTE"));
    expect(p).not.toHaveBeenCalled();
  });

  it("stdio (padrão) entrega ao runStdio um construtor que cria o servidor", () => {
    const p = preparar();
    iniciar("conector-teste", () => p, {});
    expect(runStdio).toHaveBeenCalledOnce();
    const [nome, construir] = runStdio.mock.calls[0];
    expect(nome).toBe("conector-teste");
    expect(construir()).toEqual({ server: {}, summary: "2 ferramentas" });
    expect(p.criar).toHaveBeenCalledOnce();
    expect(escutar).not.toHaveBeenCalled();
  });

  it("http sem OAuth escuta na porta configurada, avisa no log e fecha no SIGTERM", async () => {
    const servidor = servidorFalso();
    escutar.mockResolvedValue(servidor);
    exit.mockImplementation((() => undefined) as never);
    iniciar("conector-teste", preparar, { MCP_TRANSPORTE: "http", MCP_HTTP_PORTA: "9999", MCP_HTTP_HOST: "127.0.0.1" });
    await esperar();
    expect(escutar).toHaveBeenCalledWith(
      expect.objectContaining({ nome: "conector-teste", oauth: undefined, limitePorMinuto: 120 }),
      9999,
      "127.0.0.1",
    );
    expect(err).toHaveBeenCalledWith(
      expect.stringMatching(/pronto \(http, porta 4321\)\. 2 ferramentas ATENÇÃO: sem OAuth/),
    );
    expect(once.mock.calls.map((c: unknown[]) => c[0])).toEqual(["SIGTERM", "SIGINT"]);
    const parar = once.mock.calls[0][1] as () => void;
    parar();
    expect(servidor.close).toHaveBeenCalledOnce();
    expect(exit).toHaveBeenCalledWith(0);
  });

  it("repassa a versão do conector ao stdio e ao log do http", async () => {
    const comVersao = () => ({ ...preparar(), versao: "1.2.3" });
    iniciar("conector-teste", comVersao, {});
    expect(runStdio.mock.calls[0][1]()).toMatchObject({ versao: "1.2.3" });

    escutar.mockResolvedValue(servidorFalso());
    iniciar("conector-teste", comVersao, { MCP_TRANSPORTE: "http" });
    await esperar();
    expect(err).toHaveBeenCalledWith(expect.stringMatching(/^conector-teste v1\.2\.3 pronto \(http/));
  });

  it("http com OAuth anuncia que o OAuth está ligado", async () => {
    escutar.mockResolvedValue(servidorFalso(8080));
    iniciar("conector-teste", preparar, {
      MCP_TRANSPORTE: "http",
      MCP_OAUTH_EMISSOR: "https://login.exemplo.com.br/",
      MCP_URL_PUBLICA: "https://mcp.exemplo.com.br/erp/mcp",
      MCP_OAUTH_USUARIOS: "dono@exemplo.com.br",
    });
    await esperar();
    expect(escutar.mock.calls[0][0].oauth?.emissor).toBe("https://login.exemplo.com.br/");
    expect(err).toHaveBeenCalledWith(expect.stringMatching(/OAuth ligado\.$/));
  });

  it("erro de configuração do HTTP sai com código 1 e mensagem amigável", async () => {
    exit.mockImplementation((() => undefined) as never);
    iniciar("conector-teste", preparar, { MCP_TRANSPORTE: "http", MCP_HTTP_PORTA: "abc" });
    await esperar();
    expect(err).toHaveBeenCalledWith('[conector-teste] Erro de configuração: MCP_HTTP_PORTA inválida: "abc".');
    expect(exit).toHaveBeenCalledWith(1);
    expect(escutar).not.toHaveBeenCalled();
  });

  it("falha inesperada ao escutar sai com código 1 como erro fatal", async () => {
    exit.mockImplementation((() => undefined) as never);
    escutar.mockRejectedValue(new Error("EADDRINUSE"));
    iniciar("conector-teste", preparar, { MCP_TRANSPORTE: "http" });
    await esperar();
    expect(err).toHaveBeenCalledWith("[conector-teste] Erro fatal: Error: EADDRINUSE");
    expect(exit).toHaveBeenCalledWith(1);
  });
});
