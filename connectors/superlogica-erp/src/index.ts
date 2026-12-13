#!/usr/bin/env node
import { runStdio } from "@mcp-imobiliarias/core/stdio.js";
import { loadErpConfig } from "./config.js";
import { createErpServer, ERP_SERVER_NAME } from "./server.js";

runStdio(ERP_SERVER_NAME, () => ({ server: createErpServer(loadErpConfig()), summary: "" }));
