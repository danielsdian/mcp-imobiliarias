import { describe, expect, it } from "vitest";
import { ConfigError, DEFAULT_BASE_URL, loadConfig } from "../src/config.js";

const base = { SUPERLOGICA_APP_TOKEN: "a", SUPERLOGICA_ACCESS_TOKEN: "b" };

describe("loadConfig", () => {
  it("usa valores padrão", () => {
    const c = loadConfig(base);
    expect(c.baseUrl).toBe(DEFAULT_BASE_URL);
    expect(c.maskSensitive).toBe(true);
    expect(c.timeoutMs).toBe(20_000);
  });

  it("exige os dois tokens", () => {
    expect(() => loadConfig({})).toThrow(ConfigError);
    expect(() => loadConfig({ SUPERLOGICA_APP_TOKEN: "a" })).toThrow("SUPERLOGICA_ACCESS_TOKEN");
  });

  it("exige HTTPS e números válidos", () => {
    expect(() => loadConfig({ ...base, SUPERLOGICA_BASE_URL: "http://x.test" })).toThrow("HTTPS");
    expect(() => loadConfig({ ...base, SUPERLOGICA_TIMEOUT_MS: "abc" })).toThrow("inteiro positivo");
  });

  it("permite desligar a máscara e remove barra final da URL", () => {
    const c = loadConfig({ ...base, SUPERLOGICA_MASK_SENSITIVE: "false", SUPERLOGICA_BASE_URL: "https://x.test/api/" });
    expect(c.maskSensitive).toBe(false);
    expect(c.baseUrl).toBe("https://x.test/api");
  });
});
