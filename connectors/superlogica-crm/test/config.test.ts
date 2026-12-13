import { describe, expect, it } from "vitest";
import { DEFAULT_ARBO_IMOVEIS_URL, loadCrmConfig } from "../src/config.js";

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
