// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
import { describe, expect, it } from "vitest";
import { DEFAULT_BASE_URL, loadErpConfig } from "../src/config.js";

const erp = { SUPERLOGICA_APP_TOKEN: "a", SUPERLOGICA_ACCESS_TOKEN: "b" };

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
