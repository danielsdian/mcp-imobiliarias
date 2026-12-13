// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
import { COMMON } from "../../../test-utils/helpers.js";
import type { ErpConfig } from "../src/config.js";

export const SL = {
  appToken: "app-token-de-teste",
  accessToken: "access-token-de-teste",
  baseUrl: "https://api.exemplo.test/imobiliaria/api",
  financeiroBaseUrl: "https://api.exemplo.test/v2/financeiro",
};

export const ERP_CONFIG: ErpConfig = { ...COMMON, ...SL };
