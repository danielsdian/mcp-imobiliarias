// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
import { describe, expect, it } from "vitest";
import { READ_ONLY_ANNOTATIONS } from "../src/tool.js";

describe("READ_ONLY_ANNOTATIONS", () => {
  it("é somente leitura, não destrutiva e idempotente", () => {
    expect(READ_ONLY_ANNOTATIONS).toEqual({ readOnlyHint: true, destructiveHint: false, idempotentHint: true });
  });
});
