#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
import { iniciar } from "@mcp-imobiliarias/core/entrada.js";
import { loadErpConfig } from "./config.js";
import { ERP_SERVER_NAME, fabricaErp, resumoErp } from "./server.js";
import { VERSAO } from "./versao.js";

iniciar(ERP_SERVER_NAME, () => {
  const config = loadErpConfig();
  return { criar: fabricaErp(config), summary: resumoErp(config), versao: VERSAO };
});
