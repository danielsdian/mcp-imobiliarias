# Regras do núcleo `@mcp-imobiliarias/core`

Valem para todos os arquivos desta pasta. Código aqui é usado por todos os conectores Node: uma mudança afeta todos.

- `http.ts`: `getJson()` é o caminho de toda leitura HTTP. Só GET, timeout obrigatório, HTTPS. Não acrescente outro verbo aqui: a escrita fica no módulo `escrita/` de cada conector, com rotas fixas, prévia, confirmação e auditoria (veja a regra 1 do [`AGENTS.md`](../../AGENTS.md) da raiz).
- `mask.ts`: máscara LGPD por nome de campo (documento, banco, segredo) e por conteúdo (CPF/CNPJ com dígito verificador). Prefixos `id_`, `fl_`, `dt_`, `vl_` nunca são mascarados. Toda regra nova precisa de teste em `test/mask.test.ts`, com caso positivo e negativo. A máscara do WhatsApp (`connectors/whatsapp/mcp/mascara.py`) deve seguir as mesmas regras de conteúdo.
- `server.ts`: `formatResult()` faz compactação (remove nulos e vazios), máscara, JSON minificado e truncagem com aviso, nessa ordem. Toda ferramenta é registrada com `readOnlyHint: true` e `destructiveHint: false`, a menos que declare `annotations` (só as de escrita do ERP fazem isso).
- `config.ts`: variáveis comuns (`MCP_TIMEOUT_MS`, `MCP_MAX_RESPONSE_CHARS`, `MCP_MASK_SENSITIVE`), com os nomes antigos `SUPERLOGICA_*` ainda aceitos.
- `http.ts` não segue redirecionamento e oculta tokens de URL nos erros; `mask.ts` ignora `__proto__`, `constructor` e `prototype`. `test/arquitetura.test.ts` vigia SPDX, isolamento de imports, escrita fora de `escrita/`, Dockerfiles, vazamentos e links dos `.md`: se ele falhar, corrija o código, não o teste.
- `telefone.ts`: normalização de telefones (E.164, zero de tronco, DDD, nono dígito, chave `55 + DDD + 8 últimos`). Mudou a regra, mude `test-utils/fixtures-seguranca.json`: o mesmo arquivo é validado por `test/fixtures-seguranca.test.ts` e por `connectors/whatsapp/mcp/tests/test_fixtures_seguranca.py` (`telefone.py` e `mascara.py` devem concordar).
- `escrita.ts`: peças comuns de toda escrita (sem HTTP): `Previas` (idPrevia = expiração + HMAC-SHA256 de ação, identificador, expiração e hash do conteúdo canônico; conferido com `crypto.timingSafeEqual`; validade configurável, 10 min por padrão e 15 no Google; uso único) e `AuditoriaEscrita` (linha JSON em stderr e arquivo 600; `campos` e `motivo` passam pela máscara). Os módulos `escrita/` dos conectores só estendem essas classes; não reimplemente a verificação do HMAC. Cobertura adversarial em `test/escrita.test.ts`.
- `test/mcp-contrato.test.ts` sobe os servidores dos conectores e confere descrições dentro do orçamento, `.describe()` em todo parâmetro, anotações coerentes e nenhum parâmetro de URL, caminho ou método. Ferramenta nova que quebrar o contrato: corrija a ferramenta, não o teste.
- Os conectores importam como `@mcp-imobiliarias/core/<arquivo>.js`. Não importe nada de `connectors/` aqui.

Validação: `npm run typecheck && npx vitest run packages/core` e depois a suíte inteira (`npm test`), porque todos os conectores dependem do núcleo.
