import { describe, expect, it } from "vitest";
import { ConfigError, loadCommonConfig } from "../src/core/config.js";
import { DEFAULT_ARBO_IMOVEIS_URL, loadCrmConfig } from "../src/crm/config.js";
import { DEFAULT_BASE_URL, loadErpConfig } from "../src/erp/config.js";
import { loadGoogleConfig } from "../src/google/config.js";

const erp = { SUPERLOGICA_APP_TOKEN: "a", SUPERLOGICA_ACCESS_TOKEN: "b" };

describe("configuração comum", () => {
  it("usa valores padrão", () => {
    expect(loadCommonConfig({})).toEqual({ timeoutMs: 20_000, maxResponseChars: 60_000, maskSensitive: true });
  });

  it("aceita MCP_* e, por compatibilidade, SUPERLOGICA_*", () => {
    expect(loadCommonConfig({ MCP_TIMEOUT_MS: "5000" }).timeoutMs).toBe(5000);
    expect(loadCommonConfig({ SUPERLOGICA_MASK_SENSITIVE: "false" }).maskSensitive).toBe(false);
    expect(loadCommonConfig({ MCP_MASK_SENSITIVE: "true", SUPERLOGICA_MASK_SENSITIVE: "false" }).maskSensitive).toBe(true);
  });

  it("recusa números inválidos", () => {
    expect(() => loadCommonConfig({ MCP_TIMEOUT_MS: "abc" })).toThrow(ConfigError);
  });
});

describe("ERP", () => {
  it("lê tokens e URL padrão", () => {
    expect(loadErpConfig(erp)).toMatchObject({ appToken: "a", accessToken: "b", baseUrl: DEFAULT_BASE_URL });
  });

  it("exige os dois tokens", () => {
    expect(() => loadErpConfig({})).toThrow("SUPERLOGICA_APP_TOKEN, SUPERLOGICA_ACCESS_TOKEN");
    expect(() => loadErpConfig({ SUPERLOGICA_APP_TOKEN: "a" })).toThrow("SUPERLOGICA_ACCESS_TOKEN");
  });

  it("exige HTTPS e remove barra final", () => {
    expect(() => loadErpConfig({ ...erp, SUPERLOGICA_BASE_URL: "http://x.test" })).toThrow("HTTPS");
    expect(loadErpConfig({ ...erp, SUPERLOGICA_BASE_URL: "https://x.test/api/" }).baseUrl).toBe("https://x.test/api");
  });
});

describe("CRM", () => {
  it("aceita só um dos tokens", () => {
    const c = loadCrmConfig({ ARBO_IMOVEIS_TOKEN: "t" });
    expect(c).toMatchObject({ imoveisToken: "t", leadsToken: undefined, imoveisBaseUrl: DEFAULT_ARBO_IMOVEIS_URL });
  });

  it("exige pelo menos um token e HTTPS", () => {
    expect(() => loadCrmConfig({})).toThrow("ARBO_IMOVEIS_TOKEN");
    expect(() => loadCrmConfig({ ARBO_LEADS_TOKEN: "t", ARBO_LEADS_BASE_URL: "http://x.test" })).toThrow("HTTPS");
  });
});

describe("Google", () => {
  it("exige as três variáveis", () => {
    expect(loadGoogleConfig({ GOOGLE_CLIENT_ID: "i", GOOGLE_CLIENT_SECRET: "s", GOOGLE_REFRESH_TOKEN: "r" })).toMatchObject({
      clientId: "i",
      clientSecret: "s",
      refreshToken: "r",
    });
    expect(() => loadGoogleConfig({ GOOGLE_CLIENT_ID: "x" })).toThrow("GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN");
  });
});
