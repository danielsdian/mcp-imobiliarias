# Regras do repositório para agentes de IA

Este arquivo define arquitetura, convenções e limites para assistentes de código (Claude Code, Codex, Copilot, Cursor, Gemini CLI) que trabalham em `mcp-imobiliarias`. Claude Code, Codex e Cursor leem este arquivo nativamente; o Gemini CLI é apontado para ele por `.gemini/settings.json` e o Copilot por `.github/copilot-instructions.md`. Mantenha as regras aqui, não em arquivos específicos de cada ferramenta. Cada `CLAUDE.md` só importa o `AGENTS.md` da mesma pasta (`@AGENTS.md`), para o Claude Code carregar as mesmas regras.

## 1. O que é o projeto

Monorepo de **conectores MCP** (Model Context Protocol) que dão ao Claude acesso de **leitura e escrita controlada** aos sistemas de uma imobiliária. Usa npm workspaces e TypeScript com project references:

| Conector | Pasta | Sistema |
| :---- | :---- | :---- |
| `superlogica-erp` | `connectors/superlogica-erp/src/` | ERP Superlógica Imobiliárias |
| `google-contatos` | `connectors/google-contatos/src/` | Google Contatos (People API) |
| `whatsapp` | `connectors/whatsapp/` | WhatsApp: ponte Go (whatsmeow) que só grava + MCP Python que só lê, com testes e Dockerfiles próprios |

Cada conector Node é um pacote `@mcp-imobiliarias/<conector>` com `src/` (`client.ts`, `tools.ts`, `config.ts`, `server.ts`, `index.ts`), `test/` e `README.md`. O núcleo compartilhado é o pacote `@mcp-imobiliarias/core`, em `packages/core/src/` (`http.ts`, `mask.ts`, `config.ts`, `server.ts`, `stdio.ts`, `tool.ts`). Os conectores importam o núcleo como `@mcp-imobiliarias/core/<arquivo>.js`. Veja [docs/ARQUITETURA.md](docs/ARQUITETURA.md).

**Não junte os conectores** nem faça um importar o cliente do outro: o cruzamento entre sistemas é feito pelo Claude, chamando os dois. Código comum vai para `packages/core/src/`.

## 2. Regras invioláveis

1. **Leitura e escrita separadas, escrita sempre com salvaguardas.** Leitura e escrita ficam em clientes e módulos separados. Toda leitura HTTP passa por `getJson()` em `packages/core/src/http.ts` (só GET); a única outra chamada de leitura que não é GET é a troca do refresh token numa URL fixa do OAuth do Google. Toda escrita (ERP, WhatsApp ou outro conector) segue o mesmo modelo, cujos exemplos são `connectors/superlogica-erp/src/escrita/` e `connectors/google-contatos/src/escrita/`: ligada por variável de ambiente própria, operações e pares método/rota fixos no código, prévia do que vai mudar, gravação só com confirmação explícita do usuário (`confirmar` + id de prévia), anotações MCP corretas (`readOnlyHint: false`, `destructiveHint`, `idempotentHint`) e registro de auditoria. `DELETE` e operações que envolvam dinheiro exigem decisão explícita do mantenedor (veja [docs/ARQUITETURA.md](docs/ARQUITETURA.md#fase-3-em-andamento-acesso-de-escrita)).
2. **Rotas fixas.** Ferramentas chamam rotas declaradas no código. Nunca crie uma ferramenta que receba URL, caminho ou método vindos do modelo. Identificadores que entram no caminho da URL são validados (`[A-Za-z0-9_-]`).
3. **Máscara LGPD sempre.** Toda resposta passa por `formatResult()` → `maskSensitive()`. Ao adicionar uma fonte com campos sensíveis novos, estenda `packages/core/src/mask.ts` e os testes de `packages/core/test/mask.test.ts`.
4. **Sem segredos no repositório.** Credenciais só por variáveis de ambiente (veja `.env.example`). Não leia `.env` nem `claude_desktop_config.json`. Nunca escreva tokens reais em testes, exemplos ou commits.
5. **Sem armazenamento.** O servidor não guarda dados das fontes (sem cache em disco, banco ou log de respostas). Logs vão para stderr e não incluem conteúdo de respostas. A auditoria das escritas grava em arquivo só IDs, códigos e hashes, nunca texto livre. A única exceção é a ponte do WhatsApp, que por natureza guarda a sessão e as mensagens num volume local (veja o [caso de segurança](ASSURANCE_CASE.md#whatsapp)). No WhatsApp, o que a ponte pode fazer (envio, leitura confirmada, presença) é definido em [`connectors/whatsapp/AGENTS.md`](connectors/whatsapp/AGENTS.md), e a máscara fica em `connectors/whatsapp/mcp/mascara.py`.
6. **Sem dados de uma imobiliária específica.** O repositório é público e genérico: nada de domínios, nomes de empresas, telefones, contas, caminhos pessoais ou IDs de licença em arquivos versionados. Use exemplos como `mcp.exemplo.com.br`.
7. **URLs de conectores remotos são credenciais.** Nunca escreva uma URL real de conector (com o segredo do caminho) em arquivos, issues, PRs ou logs.

## 3. Documentação das APIs (consulte, não adivinhe)

- ERP: [especificação oficial no SwaggerHub](https://portal.swaggerhub.com/apis/superlogicaimobi/superlogica-imobiliarias-api/1.0.0) e a API Financeiro (`api.superlogica.net/v2/financeiro`, mesmos tokens). Datas da API sempre em **MM/DD/AAAA**: DD/MM dá erro 500 (as ferramentas convertem com `toSuperlogicaDate()`). Algumas rotas ignoram `itensPorPagina` (ex.: `/caixa`): pagine no conector com `transform`.
- Google Contatos: [People API](https://developers.google.com/people/api/rest), escopo `contacts.readonly` (`contacts` só com a escrita ligada). O [MCP oficial](https://developers.google.com/people/v1/configure-mcp-server) só busca contatos; o conector próprio existe para listar a agenda, compará-la com o ERP e corrigi-la. Não recrie um conector para algo que já tem MCP oficial adequado.
- MCP: [modelcontextprotocol.io](https://modelcontextprotocol.io) e o SDK 2.x (`@modelcontextprotocol/server`; `@modelcontextprotocol/client` só nos testes).

## 4. Como adicionar uma ferramenta

1. Para o ERP, acrescente a rota em `READ_ONLY_PATHS` (API Imobiliárias) ou `FINANCEIRO_PATHS` (API Financeiro, com `api: "financeiro"` na ferramenta), em `connectors/superlogica-erp/src/client.ts`, e a especificação em `SUPERLOGICA_TOOLS` (`connectors/superlogica-erp/src/tools.ts`). Para o Google, adicione o método no `client.ts` e a ferramenta no `tools.ts` da pasta. Um sistema novo ganha um conector novo em `connectors/<conector>/` (veja [CONTRIBUTING.md](CONTRIBUTING.md#novo-conector)).
2. Nome em português, no padrão `verbo_objeto[_fonte]` (`listar_contratos`, `listar_despesas_imoveis_vagos`). A descrição diz o que a ferramenta devolve e quando usá-la.
3. Esquema de entrada com zod, com limites (`max`, `int`, `enum`) e `describe()` em cada campo.
4. Testes com `fetch` simulado: URL e parâmetros enviados, headers de autenticação, formato da resposta e máscara.
5. Atualize a tabela de ferramentas do README do conector, a contagem no [catálogo](README.md), e, se mudou variável de ambiente, `.env.example` e [DOCKER.md](DOCKER.md).

## 5. Validação

Antes de concluir qualquer mudança, rode:

```bash
npm run typecheck && npm test && npm run build
npm run lint:md
```

O CI (`.github/workflows/ci.yml`) roda as mesmas verificações em Node 22, 24 e 26.

## 6. Commits e PRs

- Títulos de commit e de PR no padrão [Conventional Commits](https://www.conventionalcommits.org/pt-br/), com o conector no escopo quando couber (`feat(erp): ...`, `fix(whatsapp): ...`, `docs:`, `ci:`, `deps:`). O merge é por squash, então o **título do PR** vira o commit que o release-please lê.
- Um assunto por PR, preenchendo o modelo de PR. Agentes nunca fazem merge; toda mudança passa por revisão humana.
- **Sign-off DCO obrigatório:** todo commit usa `git commit -s` ([CONTRIBUTING.md](CONTRIBUTING.md)). Todo arquivo novo `.ts`, `.py`, `.go` ou `.sh` começa na linha 1 com `SPDX-License-Identifier: AGPL-3.0-only` (`//` em TS/Go, `#` em Python).
- **Versões e changelogs são automáticos** ([release-please](https://github.com/googleapis/release-please), `release-please-config.json`): `feat` sobe a versão menor e `fix`/`deps` a correção (antes da 1.0, mudança incompatível com `!` sobe a menor). Não edite `connectors/*/CHANGELOG.md`, `.release-please-manifest.json` nem a versão nos `package.json`/`version.txt`: o PR de release faz isso. Mudanças em `packages/core/` e `docker/` contam como mudanças do `superlogica-erp`; as do núcleo, do `node.Dockerfile` e do `supergateway` contam também para o `google-contatos`.

## 7. Roteamento por domínio

Leia só o `AGENTS.md` do domínio que você está editando, além deste; não carregue todos para uma única tarefa. O arquivo `.github/instructions/*.instructions.md` correspondente é injetado automaticamente pelo `applyTo` (Copilot), e o Claude Code carrega o `CLAUDE.md` da pasta ao abrir um arquivo dela.

| Área | Regras do domínio | Arquivo de instruções | Subagente (Claude Code) |
| :---- | :---- | :---- | :---- |
| `connectors/superlogica-erp/` | [`connectors/superlogica-erp/AGENTS.md`](connectors/superlogica-erp/AGENTS.md) | `superlogica-erp.instructions.md` | `superlogica-erp` |
| `connectors/google-contatos/` | [`connectors/google-contatos/AGENTS.md`](connectors/google-contatos/AGENTS.md) | `google-contatos.instructions.md` | `google-contatos` |
| `connectors/whatsapp/` | [`connectors/whatsapp/AGENTS.md`](connectors/whatsapp/AGENTS.md) | `whatsapp.instructions.md` | `whatsapp` |
| `packages/core/` | [`packages/core/AGENTS.md`](packages/core/AGENTS.md) | `core.instructions.md` | `core` |
| `docker/`, Dockerfiles | [`docker/AGENTS.md`](docker/AGENTS.md) | `docker.instructions.md` | `infra` |
| `.github/workflows/*.yml` | — | `workflows.instructions.md` | `infra` |
| `**/*.md` | — | `docs.instructions.md` | `docs` |

Um conector novo ganha o seu próprio `AGENTS.md` e `CLAUDE.md`, uma linha nesta tabela, um arquivo de instruções e, se fizer sentido, um subagente em `.claude/agents/`.

## 8. Ferramentas para agentes de IA

- **Linha de comando:** `git`, Node.js 22+ com npm, Go (versão do `go.mod` da ponte) e Python 3.15 para o WhatsApp. Nada mais precisa ser instalado.
- **Comandos que um agente pode rodar livremente** (só leem ou geram arquivos ignorados): `npm run typecheck`, `npm test`, `npm run build`, `npm run lint:md`, `go vet ./...` e `go test ./...` em `connectors/whatsapp/bridge`, e `python -m pytest -q` em `connectors/whatsapp/mcp`.
- **Arquivos gerados (não edite à mão):** `package-lock.json` (inclusive `docker/supergateway/`), `go.sum`, `connectors/whatsapp/mcp/requirements*.txt` (regenerados com `uv pip compile` a partir dos `.in`), e os `connectors/*/CHANGELOG.md`, `.release-please-manifest.json` e `connectors/whatsapp/version.txt` (mantidos pelo PR de release).
- **Configuração por ferramenta:**
  - Claude Code: `.claude/settings.json` libera os comandos acima e a documentação das APIs, pede confirmação antes de `git push` e de editar `LICENSE` ou o ruleset, e bloqueia leitura de `.env` e edição de arquivos gerados. Os subagentes por domínio ficam em `.claude/agents/`. Ajustes pessoais vão no `.claude/settings.local.json` (ignorado pelo git).
  - VS Code (Copilot): `.vscode/extensions.json` recomenda as extensões, `.vscode/tasks.json` tem as tarefas de validação (**Ctrl+Shift+B** roda a validação Node completa) e `.github/instructions/` traz as regras por domínio.
  - Gemini CLI: `.gemini/settings.json` carrega o `AGENTS.md`.

## 9. Mapa rápido do repositório

- `packages/core/src/`: `http.ts` (único leitor HTTP, `getJson()` só com GET), `mask.ts` (máscara LGPD), `config.ts`, `server.ts` (fábrica do servidor MCP), `stdio.ts`, `tool.ts` (`formatResult`), `telefone.ts` (normalização de telefones, usada pelo `google-contatos`), `escrita.ts` (prévia HMAC com `timingSafeEqual`, validade e auditoria, comuns às escritas).
- `connectors/superlogica-erp/src/`: `client.ts` (rotas fixas `READ_ONLY_PATHS` e `FINANCEIRO_PATHS`), `tools.ts` (leitura), `relatorios.ts` e `relatorios/` (DRE e fluxo de caixa, em módulos), `resumos.ts` (situação de imóvel e pessoa), `escrita/` (desligada por padrão).
- `connectors/google-contatos/src/`: `client.ts`, `tools.ts`, `comparacao.ts` (agenda × ERP), `telefone.ts` (reexporta o do núcleo), `auth.ts` (`npm run google:auth`), `escrita/` (desligada por padrão).
- `connectors/whatsapp/`: `bridge/` (Go, whatsmeow, só grava), `mcp/` (Python, só lê; `server.py` + `config`/`app`/`banco`/`ferramentas_*`; máscara em `mascara.py`), com Dockerfiles próprios.
- `docker/`: `node.Dockerfile` (`ARG CONNECTOR`) e `supergateway/` (lockfile próprio).
- `.github/workflows/`: `ci.yml` (Node 22, 24 e 26, Go, Python e markdown), `docker.yml`, `release.yml` (release-please), `dependency-review.yml`, `scorecard.yml`, `dependabot-auto-merge.yml`, `auto-merge.yml`.
- Testes: `packages/*/test/` e `connectors/*/test/` (Vitest, `fetch` simulado); helpers e `fixtures-seguranca.json` (casos fictícios de máscara e telefone, validados pelo núcleo e pelo MCP Python do WhatsApp) em `test-utils/`.
- Comandos: `npm run check` (typecheck, testes e markdown), `npm run test:core`, `npm run test:erp`, `npm run test:google`, `npm run build`.
- Documentos: `README.md` (catálogo), `DOCKER.md`, `ASSURANCE_CASE.md` (casos de segurança), `docs/ARQUITETURA.md`, `ROADMAP.md`, `SECURITY.md`, `.github/SUPPORT.md`, `.github/CODE_OF_CONDUCT.md`.
- Configuração de agentes: `.claude/` (`settings.json`, `agents/`, `commands/`), `.gemini/settings.json` e `.geminiignore`, `.github/copilot-instructions.md`, `.github/instructions/`.
