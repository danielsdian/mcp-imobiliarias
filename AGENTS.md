# Regras do repositório para agentes de IA

Regras únicas para Claude Code, Codex, Cursor, Copilot (`.github/copilot-instructions.md`) e Gemini CLI (`.gemini/settings.json`). Cada `CLAUDE.md` só importa o `AGENTS.md` da pasta (`@AGENTS.md`). Mantenha as regras aqui, curtas e sem repetir o que os `AGENTS.md` de domínio já dizem.

## 1. Projeto

Monorepo (npm workspaces, TypeScript com project references) do **conector MCP do ERP Superlógica Imobiliárias** (`connectors/superlogica-erp/`) e do núcleo comum (`packages/core/`, publicado no npm como `@danielsdian/mcp-core`). O WhatsApp, o Google Contatos e a Scaza têm repositórios próprios ([ADR 0006](docs/adr/0006-cisao-do-monorepo.md)); mudança no núcleo que eles usam sai numa release do núcleo e chega a eles pelo Dependabot.

O conector tem `src/` (`client.ts`, `tools.ts`, `config.ts`, `server.ts`, `index.ts`; no ERP, ferramentas em `ferramentas/`), `test/` e `README.md`, e importa o núcleo `packages/core/src/` (`http`, `mask`, `server`, `entrada` stdio ou HTTP com `oauth`, `escrita` com prévia e auditoria, `telefone`) como `@mcp-imobiliarias/core/<arquivo>.js`. Um conector nunca importa outro: quem cruza sistemas é o Claude. Detalhes em [docs/ARQUITETURA.md](docs/ARQUITETURA.md).

## 2. Regras invioláveis

1. **Leitura e escrita separadas; escrita com salvaguardas.** Toda leitura HTTP passa por `getJson()` (`packages/core/src/http.ts`, só GET); a exceção é a chave pública (JWKS) do provedor OAuth do servidor remoto (`packages/core/src/oauth.ts`). Escrita só em módulos `escrita/`, no modelo de `connectors/superlogica-erp/src/escrita/`: variável de ambiente própria, operações e pares método/rota fixos, prévia, gravação só com `confirmar` + `idPrevia` após aprovação do usuário, anotações MCP corretas e auditoria. `DELETE` e operações com dinheiro exigem decisão do mantenedor.
2. **Rotas fixas.** Nenhuma ferramenta recebe URL, caminho ou método do modelo. IDs que entram no caminho são validados (`[A-Za-z0-9_-]`).
3. **Máscara LGPD sempre.** Toda resposta passa por `formatResult()` → `maskSensitive()`. Campo sensível novo: estenda `packages/core/src/mask.ts` e `packages/core/test/mask.test.ts` (a máscara do WhatsApp, no repositório mcp-whatsapp, segue as mesmas regras).
4. **Sem segredos.** Credenciais só por variáveis de ambiente (`.env.example`). Não leia `.env` nem `claude_desktop_config.json`; nunca escreva tokens reais.
5. **Sem armazenamento.** Nada de cache, banco ou log de respostas; logs em stderr sem conteúdo. A auditoria grava só IDs, códigos e hashes.
6. **Repositório público e genérico.** Nenhum domínio, empresa, telefone, conta, caminho pessoal ou ID de licença real; use `mcp.exemplo.com.br`.
7. **URL de conector remoto é credencial.** Nunca a escreva em arquivos, issues, PRs ou logs.
8. **Economia de tokens.** Cada ferramenta e cada resposta custa tokens em toda conversa:
   - descrição da ferramenta em uma ou duas frases (o que devolve e quando usar), `describe()` de parâmetro em poucas palavras, sem repetir o que as instruções do servidor já dizem (máscara, formato de data);
   - prefira um parâmetro (`papel`, `tipo`, `detalhado`) a ferramentas quase iguais;
   - respostas enxutas por padrão: colunas principais, `completo: true` para o resto, paginação com padrão pequeno;
   - ferramentas desligadas não são registradas;
   - o teste de listagem do ERP tem um teto de tamanho: se precisar subir, justifique no PR.
9. **Dependências e imagens endurecidas** (checado em `packages/core/test/arquitetura.test.ts`):
   - lockfile sincronizado (`package-lock.json`) e na última versão estável;
   - imagem base com tag estável (nada de `alpha`, `beta`, `rc`, `a2`) e digest;
   - Alpine: `apk upgrade --no-cache` (com `ARG ALPINE_UPGRADE_REV`, sem misturar `edge`);
   - imagem final enxuta: sem npm/npx/corepack/yarn (o build confere);
   - mínimos das varreduras (14/12/2026 e 18/12/2026): `tar>=8.0.2`, `glob>=14.0.6`, `minimatch>=11.0.8` (se voltarem ao lockfile, use `overrides`) e, no Alpine 3.25 (`x86_64`), `busybox`/`ssl_client>=1.38.0-r12`.

## 3. APIs (consulte, não adivinhe)

- ERP: [SwaggerHub](https://portal.swaggerhub.com/apis/superlogicaimobi/superlogica-imobiliarias-api/1.0.0) e API Financeiro (`api.superlogica.net/v2/financeiro`, mesmos tokens; [documentação](https://apiassinaturas.superlogica.com/)). O Apiary antigo foi revogado (suporte da Superlógica, 22/12/2026): não o use como fonte. Armadilhas em [`connectors/superlogica-erp/AGENTS.md`](connectors/superlogica-erp/AGENTS.md).
- MCP: [modelcontextprotocol.io](https://modelcontextprotocol.io).

## 4. Nova ferramenta

Siga o [`AGENTS.md`](connectors/superlogica-erp/AGENTS.md) do conector: nome em português `verbo_objeto[_fonte]`, esquema zod com limites e `describe()`, teste com `fetch` simulado (URL, parâmetros, autenticação, máscara), tabela do README do conector e contagem no [README](README.md); variável nova vai em `.env.example`, [DOCKER.md](DOCKER.md) e, se o usuário configura, no `user_config` do `manifest.json` do conector (extensão `.mcpb`). Sistema novo ganha repositório próprio, no modelo dos irmãos ([ADR 0006](docs/adr/0006-cisao-do-monorepo.md)).

## 5. Validação, commits e PRs

```bash
npm run check && npm run build   # typecheck, testes e markdown; por pacote: npm run test:erp|test:core
```

- Mudou descrição ou esquema de ferramenta: rode `npm run interfaces` (o CI confere o [`docs/INTERFACES.md`](docs/INTERFACES.md)). A nota TDQS sai do `tdqs.yml` na `main` ou, com `TDQS_API_KEY`, de `node scripts/exportar-tools.mjs <conector> --tdqs` ([CONTRIBUTING.md](CONTRIBUTING.md#avaliação-tdqs-das-definições)).
- Conventional Commits no título do PR, com o pacote no escopo (`feat(erp):`, `fix(core):`, `docs:`, `ci:`, `deps:`). Merge por squash: o título vira o commit que o release-please lê.
- Um assunto por PR, com o modelo de PR. Agentes nunca fazem merge. PR que não é rascunho na conta do mantenedor ganha auto-merge (`auto-merge.yml`): abra como rascunho o que precisar da decisão dele antes de entrar.
- Todo commit precisa de assinatura verificada no GitHub (o ruleset da `main` exige).
<!-- REUSE-IgnoreStart -->
- Sign-off DCO em todo commit. **Autorização permanente (Daniel, mantenedor, 14/12/2026; ele pode revogá-la a qualquer momento):** agentes de IA assinam o DCO em nome dele, e todo commit de agente termina com `Signed-off-by: Daniel Sterzeck Dian <danielsdian@users.noreply.github.com>`, junto de `Co-Authored-By` e `Claude-Session` no mesmo parágrafo (`git commit -s` só serve se `user.email` for o dele; senão escreva a linha). Só vale para commits de agente em PR de branch deste repositório e para quem estiver em `.github/dco-autorizados.txt`; sem autorização ali, agente não assina. Assinatura em nome da própria IA é recusada. O CI confere o PR e o commit de squash na main (`scripts/conferir-dco.sh`); ao mergear, mantenha a linha na mensagem do squash. Arquivo novo `.ts`, `.mjs` ou `.sh` começa com `SPDX-License-Identifier: AGPL-3.0-only`.
<!-- REUSE-IgnoreEnd -->
- Versões e changelogs são do release-please: não edite `connectors/*/CHANGELOG.md`, `.release-please-manifest.json`, nem versões em `package.json`. O release-please só vê a pasta de cada pacote: mudança em `packages/core/` gera release do núcleo (`core-vX.Y.Z`, publicada no npm) e, pelo plugin `node-workspace`, versão de correção do `superlogica-erp`; `docker/` sozinho não gera release.
- Arquivo gerado (não edite nem leia inteiro): `package-lock.json`.

## 6. Domínios

Leia só o `AGENTS.md` do domínio que está editando. O Copilot recebe o `.github/instructions/*.instructions.md` correspondente pelo `applyTo`; o Claude Code tem um subagente por domínio em `.claude/agents/`.

| Área | Regras | Subagente |
| :---- | :---- | :---- |
| `connectors/superlogica-erp/` | [`AGENTS.md`](connectors/superlogica-erp/AGENTS.md) | `superlogica-erp` |
| `packages/core/` | [`AGENTS.md`](packages/core/AGENTS.md) | `core` |
| `docker/`, Dockerfiles, `.github/workflows/` | [`docker/AGENTS.md`](docker/AGENTS.md), `workflows.instructions.md` | `infra` |
| `**/*.md` | `docs.instructions.md` | `docs` |

Comandos liberados sem confirmação (Claude Code, `.claude/settings.json`): os da validação acima. `git push` pede confirmação.
