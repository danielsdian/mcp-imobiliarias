#!/usr/bin/env node
import { runStdio } from "@mcp-imobiliarias/core/stdio.js";
import { loadCrmConfig } from "./config.js";
import { CRM_SERVER_NAME, createCrmServer, crmSources } from "./server.js";

runStdio(CRM_SERVER_NAME, () => {
  const config = loadCrmConfig();
  return { server: createCrmServer(config), summary: `APIs: ${crmSources(config).join(", ")}.` };
});
