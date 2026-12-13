import { describe, expect, it } from "vitest";
import { ConfigError, DEFAULT_ARBO_IMOVEIS_URL, DEFAULT_BASE_URL, loadConfig } from "../src/config.js";

const base = { SUPERLOGICA_APP_TOKEN: "a", SUPERLOGICA_ACCESS_TOKEN: "b" };

describe("loadConfig", () => {
  it("usa valores padrão", () => {
    const c = loadConfig(base);
    expect(c.superlogica?.baseUrl).toBe(DEFAULT_BASE_URL);
    expect(c.arbo).toBeUndefined();
    expect(c.google).toBeUndefined();
    expect(c.maskSensitive).toBe(true);
    expect(c.timeoutMs).toBe(20_000);
  });

  it("exige pelo menos uma fonte", () => {
    expect(() => loadConfig({})).toThrow("Nenhuma fonte de dados");
  });

  it("recusa grupos incompletos", () => {
    expect(() => loadConfig({ SUPERLOGICA_APP_TOKEN: "a" })).toThrow("SUPERLOGICA_ACCESS_TOKEN");
    expect(() => loadConfig({ ...base, GOOGLE_CLIENT_ID: "x" })).toThrow("GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN");
  });

  it("liga só o CRM quando só ele tem token", () => {
    const c = loadConfig({ ARBO_IMOVEIS_TOKEN: "t" });
    expect(c.superlogica).toBeUndefined();
    expect(c.arbo).toMatchObject({ imoveisToken: "t", leadsToken: undefined, imoveisBaseUrl: DEFAULT_ARBO_IMOVEIS_URL });
  });

  it("liga o Google com as três variáveis", () => {
    const c = loadConfig({ GOOGLE_CLIENT_ID: "i", GOOGLE_CLIENT_SECRET: "s", GOOGLE_REFRESH_TOKEN: "r" });
    expect(c.google).toEqual({ clientId: "i", clientSecret: "s", refreshToken: "r" });
  });

  it("exige HTTPS e números válidos", () => {
    expect(() => loadConfig({ ...base, SUPERLOGICA_BASE_URL: "http://x.test" })).toThrow("HTTPS");
    expect(() => loadConfig({ ARBO_LEADS_TOKEN: "t", ARBO_LEADS_BASE_URL: "http://x.test" })).toThrow("HTTPS");
    expect(() => loadConfig({ ...base, SUPERLOGICA_TIMEOUT_MS: "abc" })).toThrow(ConfigError);
  });

  it("permite desligar a máscara e remove barra final da URL", () => {
    const c = loadConfig({ ...base, SUPERLOGICA_MASK_SENSITIVE: "false", SUPERLOGICA_BASE_URL: "https://x.test/api/" });
    expect(c.maskSensitive).toBe(false);
    expect(c.superlogica?.baseUrl).toBe("https://x.test/api");
  });
});
