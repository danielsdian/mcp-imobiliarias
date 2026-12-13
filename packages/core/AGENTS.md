# Regras do núcleo `@mcp-imobiliarias/core`

Valem para todos os arquivos desta pasta. Código aqui é usado por todos os conectores Node: uma mudança afeta todos.

- `http.ts`: `getJson()` é o único caminho de acesso HTTP de dados. Só GET, timeout obrigatório, HTTPS. Não acrescente outro verbo.
- `mask.ts`: máscara LGPD por nome de campo (documento, banco, segredo) e por conteúdo (CPF/CNPJ com dígito verificador). Prefixos `id_`, `fl_`, `dt_`, `vl_` nunca são mascarados. Toda regra nova precisa de teste em `test/mask.test.ts`, com caso positivo e negativo. A máscara do WhatsApp (`connectors/whatsapp/mcp/mascara.py`) deve seguir as mesmas regras de conteúdo.
- `server.ts`: `formatResult()` faz compactação (remove nulos e vazios), máscara, JSON minificado e truncagem com aviso, nessa ordem. Toda ferramenta é registrada com `readOnlyHint: true` e `destructiveHint: false`, exceto as que declaram `escrita` em `tool.ts` (hoje só as do `google-contatos`, desligadas por padrão), que saem com `readOnlyHint: false` para o cliente pedir aprovação.
- `config.ts`: variáveis comuns (`MCP_TIMEOUT_MS`, `MCP_MAX_RESPONSE_CHARS`, `MCP_MASK_SENSITIVE`), com os nomes antigos `SUPERLOGICA_*` ainda aceitos.
- Os conectores importam como `@mcp-imobiliarias/core/<arquivo>.js`. Não importe nada de `connectors/` aqui.

Validação: `npm run typecheck && npx vitest run packages/core` e depois a suíte inteira (`npm test`), porque todos os conectores dependem do núcleo.
