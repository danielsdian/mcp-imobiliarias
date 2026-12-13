#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
import { runStdio } from "@mcp-imobiliarias/core/stdio.js";
import { loadGoogleConfig } from "./config.js";
import { createGoogleServer, GOOGLE_SERVER_NAME } from "./server.js";

runStdio(GOOGLE_SERVER_NAME, () => ({ server: createGoogleServer(loadGoogleConfig()), summary: "" }));
