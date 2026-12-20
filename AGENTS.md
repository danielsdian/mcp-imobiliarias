# Regras do repositório para agentes de IA

Regras únicas para Claude Code, Codex, Cursor, Copilot (`.github/copilot-instructions.md`) e Gemini CLI (`.gemini/settings.json`). Cada `CLAUDE.md` só importa o `AGENTS.md` da pasta (`@AGENTS.md`). Mantenha as regras aqui, curtas e sem repetir o que os `AGENTS.md` de domínio já dizem.

## 1. Projeto

Monorepo (npm workspaces, TypeScript com project references) de **conectores MCP** que dão ao Claude leitura e escrita controlada aos sistemas de uma imobiliária:

| Conector | Pasta | Sistema |
| :---- | :---- | :---- |
| `superlogica-erp` | `connectors/superlogica-erp/` | ERP Superlógica Imobiliárias |
| `google-contatos` | `connectors/google-contatos/` | Google Contatos (People API) |
| `whatsapp` | `connectors/whatsapp/` | Ponte Go (whatsmeow) que só grava + MCP Python que só lê |
| `scaza` | `connectors/scaza/` | Scaza (débitos e inconsistências das contas dos imóveis), somente leitura |

Conectores Node têm `src/` (`client.ts`, `tools.ts`, `config.ts`, `server.ts`, `index.ts`; no ERP, ferramentas em `ferramentas/`), `test/` e `README.md`, e importam o núcleo `packages/core/src/` (`http`, `mask`, `server`, `entrada` stdio ou HTTP com `oauth`, `escrita` com prévia e auditoria, `telefone`) como `@mcp-imobiliarias/core/<arquivo>.js`. Um conector nunca importa outro: quem cruza sistemas é o Claude. Detalhes em [docs/ARQUITETURA.md](docs/ARQUITETURA.md).

## 2. Regras invioláveis

1. **Leitura e escrita separadas; escrita com salvaguardas.** Toda leitura HTTP passa por `getJson()` (`packages/core/src/http.ts`, só GET); as exceções são a troca do refresh token do Google numa URL fixa, a chave pública (JWKS) do provedor OAuth do servidor remoto (`packages/core/src/oauth.ts` e `connectors/whatsapp/mcp/oauth.py`) e, pela [ADR 0005](docs/adr/0005-scaza-post-de-leitura-em-rotas-fixas.md), os três `POST` de leitura em rotas fixas da Scaza (`connectors/scaza/src/client.ts`). Escrita só em módulos `escrita/`, no modelo de `connectors/superlogica-erp/src/escrita/`: variável de ambiente própria, operações e pares método/rota fixos, prévia, gravação só com `confirmar` + `idPrevia` após aprovação do usuário, anotações MCP corretas e auditoria. `DELETE` e operações com dinheiro exigem decisão do mantenedor.
2. **Rotas fixas.** Nenhuma ferramenta recebe URL, caminho ou método do modelo. IDs que entram no caminho são validados (`[A-Za-z0-9_-]`).
3. **Máscara LGPD sempre.** Toda resposta passa por `formatResult()` → `maskSensitive()`. Campo sensível novo: estenda `packages/core/src/mask.ts` e `packages/core/test/mask.test.ts` (no WhatsApp, `connectors/whatsapp/mcp/mascara.py`).
4. **Sem segredos.** Credenciais só por variáveis de ambiente (`.env.example`). Não leia `.env` nem `claude_desktop_config.json`; nunca escreva tokens reais.
5. **Sem armazenamento.** Nada de cache, banco ou log de respostas; logs em stderr sem conteúdo. A auditoria grava só IDs, códigos e hashes. Exceção: a ponte do WhatsApp guarda sessão e mensagens num volume local ([caso de segurança](ASSURANCE_CASE.md#whatsapp)); o que ela pode fazer está em [`connectors/whatsapp/AGENTS.md`](connectors/whatsapp/AGENTS.md).
6. **Repositório público e genérico.** Nenhum domínio, empresa, telefone, conta, caminho pessoal ou ID de licença real; use `mcp.exemplo.com.br`.
7. **URL de conector remoto é credencial.** Nunca a escreva em arquivos, issues, PRs ou logs.
8. **Economia de tokens.** Cada ferramenta e cada resposta custa tokens em toda conversa:
   - descrição da ferramenta em uma ou duas frases (o que devolve e quando usar), `describe()` de parâmetro em poucas palavras, sem repetir o que as instruções do servidor já dizem (máscara, formato de data);
   - prefira um parâmetro (`papel`, `tipo`, `detalhado`) a ferramentas quase iguais;
   - respostas enxutas por padrão: colunas principais, `completo: true` para o resto, paginação com padrão pequeno;
   - ferramentas desligadas não são registradas;
   - o teste de listagem do ERP tem um teto de tamanho: se precisar subir, justifique no PR.
9. **Dependências e imagens endurecidas** (checado em `packages/core/test/arquitetura.test.ts`):
   - lockfiles sincronizados (`package-lock.json`, `requirements*.txt` com hashes, `go.sum`) e na última versão estável;
   - imagem base com tag estável (nada de `alpha`, `beta`, `rc`, `a2`) e digest;
   - Debian: `apt-get update && apt-get upgrade -y --no-install-recommends && rm -rf /var/lib/apt/lists/*` (com `ARG DEBIAN_UPGRADE_REV` para invalidar o cache quando sair patch, mantendo o digest `@sha256` e imprimindo versões com `dpkg-query`); Alpine: `apk upgrade --no-cache` (com `ARG ALPINE_UPGRADE_REV`, sem misturar `edge`);
   - imagem final enxuta: sem npm/npx/corepack/yarn no Node e sem pip/setuptools/wheel/ensurepip no Python (o build confere);
   - mínimos das varreduras (14/12/2026 e 18/12/2026): `tar>=8.0.2`, `glob>=14.0.6`, `minimatch>=11.0.8` (se voltarem ao lockfile, use `overrides`), `passwd`/`login.defs>=1:4.17.5-0+deb13u1` e, no Alpine 3.25 (`x86_64`), `busybox`/`ssl_client>=1.38.0-r12`;
   - Python na série 3.15 GA (nada de 3.16 alfa); subir para 3.16 quando sair GA (CVEs do 3.15.3 só têm correção lá).

## 3. APIs (consulte, não adivinhe)

- ERP: [SwaggerHub](https://portal.swaggerhub.com/apis/superlogicaimobi/superlogica-imobiliarias-api/1.0.0) e API Financeiro (`api.superlogica.net/v2/financeiro`, mesmos tokens). Armadilhas em [`connectors/superlogica-erp/AGENTS.md`](connectors/superlogica-erp/AGENTS.md).
- Google: [People API](https://developers.google.com/people/api/rest). O [MCP oficial](https://developers.google.com/people/v1/configure-mcp-server) só busca; não recrie conector para o que já tem MCP oficial adequado.
- MCP: [modelcontextprotocol.io](https://modelcontextprotocol.io).

## 4. Nova ferramenta

Siga o `AGENTS.md` do conector. Em todos: nome em português `verbo_objeto[_fonte]`, esquema zod com limites e `describe()`, teste com `fetch` simulado (URL, parâmetros, autenticação, máscara), tabela do README do conector e contagem no [catálogo](README.md); variável nova vai em `.env.example`, [DOCKER.md](DOCKER.md) e, se o usuário configura, no `user_config` do `manifest.json` do conector (extensão `.mcpb`). Sistema novo ganha conector novo ([CONTRIBUTING.md](CONTRIBUTING.md#novo-conector)) com `AGENTS.md`, `CLAUDE.md` e linha na tabela da seção 6.

## 5. Validação, commits e PRs

```bash
npm run check && npm run build   # typecheck, testes e markdown; por conector: npm run test:erp|test:google|test:core
```

- Conventional Commits no título do PR, com o conector no escopo (`feat(erp):`, `fix(whatsapp):`, `docs:`, `ci:`, `deps:`). Merge por squash: o título vira o commit que o release-please lê.
- Um assunto por PR, com o modelo de PR. Agentes nunca fazem merge.
<!-- REUSE-IgnoreStart -->
- Sign-off DCO em todo commit. **Autorização permanente (Daniel, mantenedor, 14/12/2026; ele pode revogá-la a qualquer momento):** agentes de IA assinam o DCO em nome dele, e todo commit de agente termina com `Signed-off-by: Daniel Sterzeck Dian <danielsdian@users.noreply.github.com>`, junto de `Co-Authored-By` e `Claude-Session` no mesmo parágrafo (`git commit -s` só serve se `user.email` for o dele; senão escreva a linha). Só vale para commits de agente em PR de branch deste repositório e para quem estiver em `.github/dco-autorizados.txt`; sem autorização ali, agente não assina. Assinatura em nome da própria IA é recusada. Alternativa sem assinar em nome dele: o mantenedor roda o workflow `bot-commits.yml` no PR, que recria os commits do agente com a identidade da GitHub App do bot (veja CONTRIBUTING.md). Nunca commite com o `user.email` do mantenedor: a chave do agente não é dele, o commit sai não verificado e a regra de assinatura da `main` trava o merge. O CI confere o PR e o commit de squash na main (`scripts/conferir-dco.sh`); ao mergear, mantenha a linha na mensagem do squash. Arquivo novo `.ts`, `.py`, `.go` ou `.sh` começa com `SPDX-License-Identifier: AGPL-3.0-only`.
<!-- REUSE-IgnoreEnd -->
- Versões e changelogs são do release-please: não edite `connectors/*/CHANGELOG.md`, `.release-please-manifest.json`, versões em `package.json` nem `version.txt`. O release-please só vê a pasta de cada pacote: mudança em `packages/core/` gera release do núcleo (`core-vX.Y.Z`) e, pelo plugin `node-workspace`, versão de correção do `superlogica-erp` e do `google-contatos`; `docker/` sozinho não gera release.
- Arquivos gerados (não edite nem leia inteiros): `package-lock.json`, `go.sum`, `connectors/whatsapp/mcp/requirements*.txt` (de `uv pip compile` a partir dos `.in`).

## 6. Domínios

Leia só o `AGENTS.md` do domínio que está editando. O Copilot recebe o `.github/instructions/*.instructions.md` correspondente pelo `applyTo`; o Claude Code tem um subagente por domínio em `.claude/agents/`.

| Área | Regras | Subagente |
| :---- | :---- | :---- |
| `connectors/superlogica-erp/` | [`AGENTS.md`](connectors/superlogica-erp/AGENTS.md) | `superlogica-erp` |
| `connectors/google-contatos/` | [`AGENTS.md`](connectors/google-contatos/AGENTS.md) | `google-contatos` |
| `connectors/whatsapp/` | [`AGENTS.md`](connectors/whatsapp/AGENTS.md) | `whatsapp` |
| `connectors/scaza/` | [`AGENTS.md`](connectors/scaza/AGENTS.md) | - |
| `packages/core/` | [`AGENTS.md`](packages/core/AGENTS.md) | `core` |
| `docker/`, Dockerfiles, `.github/workflows/` | [`docker/AGENTS.md`](docker/AGENTS.md), `workflows.instructions.md` | `infra` |
| `**/*.md` | `docs.instructions.md` | `docs` |

Comandos liberados sem confirmação (Claude Code, `.claude/settings.json`): os da validação acima, `go vet`/`go test` em `connectors/whatsapp/bridge` e `python -m pytest -q` em `connectors/whatsapp/mcp`. `git push` pede confirmação.
