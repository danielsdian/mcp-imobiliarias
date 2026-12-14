# Regras do núcleo `@mcp-imobiliarias/core`

Valem para todos os arquivos desta pasta. Código aqui é usado por todos os conectores Node: uma mudança afeta todos.

- `http.ts`: `getJson()` é o caminho de toda leitura HTTP. Só GET, timeout obrigatório, HTTPS. Não acrescente outro verbo aqui: a escrita fica no módulo `escrita/` de cada conector, com rotas fixas, prévia, confirmação e auditoria (veja a regra 1 do [`AGENTS.md`](../../AGENTS.md) da raiz).
- `mask.ts`: máscara LGPD por nome de campo (documento, banco, segredo) e por conteúdo (CPF/CNPJ com dígito verificador). Prefixos `id_`, `fl_`, `dt_`, `vl_` nunca são mascarados. Toda regra nova precisa de teste em `test/mask.test.ts`, com caso positivo e negativo. A máscara do WhatsApp (`connectors/whatsapp/mcp/mascara.py`) deve seguir as mesmas regras de conteúdo.
- `server.ts`: `formatResult()` faz compactação (remove nulos e vazios), máscara, JSON minificado e truncagem com aviso, nessa ordem. Toda ferramenta é registrada com `readOnlyHint: true` e `destructiveHint: false`, a menos que declare `annotations` (só as de escrita do ERP fazem isso).
- `config.ts`: variáveis comuns (`MCP_TIMEOUT_MS`, `MCP_MAX_RESPONSE_CHARS`, `MCP_MASK_SENSITIVE`), com os nomes antigos `SUPERLOGICA_*` ainda aceitos.
- `http.ts` não segue redirecionamento e oculta tokens de URL nos erros; `mask.ts` ignora `__proto__`, `constructor` e `prototype`. `test/arquitetura.test.ts` vigia SPDX, isolamento de imports, escrita fora de `escrita/`, Dockerfiles, vazamentos e links dos `.md`: se ele falhar, corrija o código, não o teste.
- Os conectores importam como `@mcp-imobiliarias/core/<arquivo>.js`. Não importe nada de `connectors/` aqui.

Validação: `npm run typecheck && npx vitest run packages/core` e depois a suíte inteira (`npm test`), porque todos os conectores dependem do núcleo.
