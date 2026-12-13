#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
import { runStdio } from "@mcp-imobiliarias/core/stdio.js";
import { loadErpConfig } from "./config.js";
import { createErpServer, ERP_SERVER_NAME } from "./server.js";

runStdio(ERP_SERVER_NAME, () => ({ server: createErpServer(loadErpConfig()), summary: "" }));
