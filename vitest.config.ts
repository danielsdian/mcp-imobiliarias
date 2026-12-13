import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Nos testes, o núcleo é usado direto do código-fonte (sem precisar de build).
    alias: [
      {
        find: /^@mcp-imobiliarias\/core\/(.*)\.js$/,
        replacement: fileURLToPath(new URL("./packages/core/src/$1.ts", import.meta.url)),
      },
    ],
  },
  test: {
    include: ["packages/*/test/**/*.test.ts", "connectors/*/test/**/*.test.ts"],
  },
});
