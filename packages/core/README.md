# @danielsdian/mcp-core

Núcleo comum dos conectores MCP TypeScript para imobiliárias ([mcp-superlogica-imobiliarias](https://github.com/danielsdian/mcp-superlogica-imobiliarias), [mcp-google-contatos](https://github.com/danielsdian/mcp-google-contatos) e [mcp-scaza](https://github.com/danielsdian/mcp-scaza)): leitura HTTP só por `GET`, máscara LGPD, configuração, escrita com prévia e confirmação (`idPrevia`), entrada stdio ou HTTP com OAuth 2.1 e fábrica de servidor MCP.

Os conectores instalam o pacote por alias, com o nome usado nos imports:

```json
"dependencies": {
  "@mcp-imobiliarias/core": "npm:@danielsdian/mcp-core@0.9.0"
}
```

```ts
import { maskSensitive } from "@mcp-imobiliarias/core/mask.js";
```

Use sempre uma versão exata. Cada versão é publicada pelo workflow de release do repositório, com proveniência do npm (Sigstore). Licença [AGPL-3.0-only](https://github.com/danielsdian/mcp-superlogica-imobiliarias/blob/main/LICENSE).
