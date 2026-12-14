# Relatório da execução noturna

Branch: `chore/overnight-improvements` (a partir de `main`). Nada foi enviado para `main`.

## Etapa 1: governança, IA e docs

**Status:** concluída, com desvios listados abaixo.
**Commit:** o hash fica no histórico da branch (`git log -1`).

### Verificações

- `npm run check` passou: typecheck, 203 testes em 14 arquivos e markdown (0 problemas).
- `npm run build` passou.
- JSON de `.claude/settings.json` e YAML dos workflows e templates foram validados.

### Feito

- Governança: `REUSE.toml`, `.well-known/security.txt` (expira em 2027-06-30), `.github/CODE_OF_CONDUCT.md` (Contributor Covenant 2.1 em PT-BR) e `.github/SUPPORT.md`. Os dois últimos foram movidos da raiz (`git mv`), e os links foram ajustados.
- `CODEOWNERS` já tinha `* @danielsdian`. Não foi alterado.
- `.github/ISSUE_TEMPLATE/config.yml`: link de dúvidas para `.github/SUPPORT.md`. `bug_report.yml`: opção `whatsapp (WhatsApp)`.
- `ci.yml`: só o bloco `concurrency`. Hashes SHA, `permissions`, matriz e nomes dos jobs não mudaram.
- `auto-merge.yml`: ligado para PRs do mantenedor e do Dependabot, não-rascunho, só com `gh` CLI.
- `.claude/`: permissões Git locais, `deny` de lockfiles e `.env`, hook `PostToolUse` com `markdownlint-cli2` para `.md`, comandos `check` e `revisar-seguranca`, e `model` nos subagentes.
- `CLAUDE.md` das subpastas usa `@./AGENTS.md`.
- `.geminiignore`, `.vscode/settings.json`, `.gitattributes`, `.editorconfig`, `.gitignore` e `.dockerignore`.
- `package.json`: scripts `check`, `test:core`, `test:erp` e `test:google`. Versões não mudaram.
- Docs: `ROADMAP` (DRE e fluxo de caixa implementados; falta validar com dados reais), `CHANGELOG`, `README` (status do google-contatos, tags das imagens e comentário do badge), `DOCKER.md`, `SECURITY.md` (LGPD), `docs/ARQUITETURA.md` (contagem e diagrama) e `connectors/google-contatos/README.md`.
- `AGENTS.md` ganhou o sign-off DCO e o cabeçalho SPDX na seção 6, e a seção 9 com o mapa rápido. Fica com 98 linhas. O texto de escrita desligada por padrão não foi tocado.

### Desvios

- **`codeql.yml` não foi criado.** O CodeQL já está em modo *default setup* (memória do projeto). Um workflow avançado com o setup padrão ligado dá erro no upload de resultados. Se a intenção é usar um workflow próprio, primeiro é preciso desligar o setup padrão em *Settings → Code security*.
- **Badge `bestpractices.dev`:** só há um comentário HTML no `README`. Falta o cadastro em <https://www.bestpractices.dev>.
- **`docs/IMPORTAR-WHATSAPP.md`:** não há menção à imagem `whatsapp-mcp` na nota histórica. Nada foi alterado.
- **Workflows, push:** ver a seção de push abaixo.

### Coordenação

- PR #33 (escrita no ERP) já está na `main`, então `superlogica-erp/src/escrita/` e `tools.ts` podem ser tocados nas próximas etapas.
- `AGENTS.md` foi editado nesta etapa. A thread paralela "Reduzir consumo de tokens" também mexe em docs. Antes de reabrir o trabalho, convém rebasear sobre esta branch.

## Etapa 2: segurança e testes do núcleo

**Status:** concluída. **Commit:** hash no histórico da branch (`git log -1`).

### Verificações

- `npm run typecheck`, `npm test` (todos os arquivos passam), `npm run build` e `npm run lint:md` passaram.
- `go vet` não pôde baixar módulos no sandbox; `gofmt -l` limpo. A única mudança em Go é o cabeçalho de `main.go`.

### Feito

- `http.ts`: `getJson()` usa `redirect: "error"` (sem seguir redirecionamentos) e `redactSecrets()` troca `access_token`, `app_token`, `token`, `secret` e `key` por `[OCULTO]` nas mensagens de erro de rede e no detalhe do corpo de erro.
- `mask.ts`: a travessia ignora `__proto__`, `constructor` e `prototype`. Regras e prefixos `id_`, `fl_`, `dt_`, `vl_` intactos.
- SPDX: faltava só em `connectors/whatsapp/bridge/main.go` (corrigido). `index.ts` dos dois conectores Node e `backup.sh` têm shebang, então o SPDX fica na linha 2, o que o teste aceita.
- Testes novos no núcleo: `http`, `server`, `stdio`, `tool` e bordas em `mask` (chaves em caixa mista, aninhamento, pollution, prefixos com valor de 11 dígitos).
- `packages/core/test/arquitetura.test.ts`: SPDX, isolamento de imports, escrita HTTP só em `escrita/` (exceção: troca de token OAuth, URL fixa), Dockerfiles (digest, sem root, sem credenciais em ENV/ARG), anti-vazamento (chaves, tokens, IPs, `.env`, `*.db`) e links relativos dos `.md`.
- `google-contatos`: `auth.test.ts` (PKCE, state, escopo, troca de código) e `tools.test.ts` (esquemas, limites, paginação, escrita condicional). `google.test.ts` ficou como estava.

### Avisos

- `connectors/whatsapp/bridge/Dockerfile` não tem `USER`: usa `distroless/static:nonroot`. O teste aceita `:nonroot` na imagem final.
- O teste de IPs e o de `*.test.*` excluem `test-utils/fixtures-seguranca.json`, que só nasce na etapa 3.

## Etapa 3: telefone, escrita timing-safe, fixtures e contrato MCP

**Status:** concluída. **Commit:** hash no histórico da branch (`git log -1`).

### Verificações

- `npm run typecheck`, `npm test` (24 arquivos, 389 testes), `npm run build` e `npm run lint:md` passaram.
- `python3 -m pytest -q` em `connectors/whatsapp/mcp`: 63 passaram.
- A branch já continha o PR #33 (`d5f2416`), então `superlogica-erp/src/escrita/` foi migrado.
- `npm ci` foi usado só para instalar as dependências no sandbox; nenhum lockfile mudou.

### Feito

- `telefone.ts` foi para `packages/core/src/` (`git mv`). `google-contatos/src/telefone.ts` só reexporta, e os imports antigos continuam valendo.
- `packages/core/src/escrita.ts`: `Previas` (HMAC-SHA256 de ação, identificador, expiração e hash do conteúdo canônico, conferido com `crypto.timingSafeEqual`; validade configurável, padrão 10 min), `ErroPrevia` (é um `ApiError`) e `AuditoriaEscrita` (stderr e arquivo 600; `campos` e `motivo` passam pela máscara; `ts`, `conector` e `operador` não podem ser sobrescritos).
- Google Contatos (15 min) e ERP (`SUPERLOGICA_ESCRITA_VALIDADE_MIN`) usam o núcleo por classes finas em `escrita/previa.ts` e `escrita/auditoria.ts`. Nomes, parâmetros, rotas e anotações das ferramentas não mudaram.
- Novo: o identificador entra no digest (Google: `resourceName` do contato; ERP: `MÉTODO rota`). O formato do `idPrevia` não mudou, mas o HMAC mudou, então prévias emitidas antes da atualização deixam de valer (validade de minutos, sem impacto).
- Novo: o registro de auditoria do ERP passa a ter o campo `conector`.
- `test-utils/fixtures-seguranca.json` (documentos, campos, prefixos protegidos com 11 dígitos e telefones) é validado por `packages/core/test/fixtures-seguranca.test.ts` e por `connectors/whatsapp/mcp/tests/test_fixtures_seguranca.py`.
- Testes novos: `escrita.test.ts` (payload adulterado, ação e identificador trocados, TTL, assinatura trocada e truncada, segredo diferente, uso único, `timingSafeEqual`, redação na auditoria) e `mcp-contrato.test.ts` (descrições, `.describe()`, anotações e ausência de URL ou método vindos do modelo, nos dois conectores com e sem escrita).
- Docs: `AGENTS.md` (mapa rápido), `packages/core/AGENTS.md`, `connectors/google-contatos/AGENTS.md`, `.claude/agents/core.md` e `google-contatos.md`.

### Avisos

- O teto de descrição no contrato MCP é de 900 caracteres, acima das atuais (a maior, `comparar_contatos_erp_google`, tem cerca de 800). Não encurtei nenhuma descrição, porque o PR #36 (aberto) mexe nas do ERP. Quando ele entrar, vale baixar o teto.
- Os testes de fixtures do Python e do TS divergem de propósito só no que cada lado implementa (campos e prefixos existem só no TS).

## Etapa 4: testes e divisão dos relatórios do ERP

**Status:** concluída. **Commit:** hash no histórico da branch (`git log -1`).

### Verificações

- `npm run typecheck`, `npm test`, `npm run build` e `npm run lint:md` passaram (25 arquivos, 414 testes; 25 novos em `relatorios-modulos.test.ts`).
- `npm ci` foi usado só para instalar as dependências no sandbox; nenhum lockfile mudou.

### Feito

- `src/relatorios.ts` (757 linhas) virou um arquivo que só reexporta a API pública, e o código foi para `src/relatorios/`: `datas.ts`, `coleta.ts` (listas, paginação, extrato do caixa), `fluxo.ts`, `dre.ts` e `ferramentas.ts`. Código movido sem mudança de lógica; só ganhou `export` o que precisou cruzar módulos. Nomes, esquemas zod, descrições, rotas e saída de `calcular_dre` e `calcular_fluxo_caixa` ficaram iguais, e os testes antigos passaram sem alteração.
- `test/relatorios-modulos.test.ts`: bordas de datas (fim de mês, bissexto, virada de ano), `lista`, `buscarPaginas` (páginas, repetição da primeira página, página vazia, limite com aviso), `buscarCaixa` (saldo só da primeira fatia, deduplicação por conta, sem id), `calcularFluxoCaixa` (vazio, não liquidados, fora do período, transferências), `montarDre` (vazio, sem categoria, linhas zeradas), `camposDe` (só nomes) e `carregarPlano` (com `idPlano`, escolha entre planos com limite de 5, sem planos).
- Docs: `connectors/superlogica-erp/AGENTS.md` e mapa do `AGENTS.md` da raiz.

### Coordenação

- **`tools.ts` não foi fatiado.** O PR #36 (aberto) reescreve e junta ferramentas do ERP em `tools.ts`; fatiar agora geraria um conflito grande. Fica para depois que o #36 entrar na `main`. `escrita/` também não foi tocada.
- `relatorios.ts` não é mexido pelo #36 (conferir ao rebasear: `server.ts` só importa `relatorioTools`).

## Etapa 5: divisão e segurança do WhatsApp

**Status:** concluída. **Commit:** hash no histórico da branch (`git log -1`).

### Verificações

- `python3 -m pytest -q` em `connectors/whatsapp/mcp`: 70 passaram (7 novos). `go vet ./...` e `go test ./...` em `bridge/` passaram; `gofmt -l` limpo.
- `npm run typecheck`, `npm test` (25 arquivos, 414 testes), `npm run build` e `npm run lint:md` passaram. `npm ci` foi usado só para instalar dependências no sandbox.
- Nenhum `requirements*.txt`, `go.sum` ou `go.mod` mudou.

### Feito

- **MCP Python:** `server.py` (505 linhas) virou o ponto de entrada (docstring, `mcp.run`, reexporta as ferramentas) e o código foi para `config.py`, `app.py` (instância `MCPServer`, `SO_LEITURA`, `_mascarado`), `banco.py` (utilitários e `_db`) e três módulos de ferramentas: `ferramentas_consulta.py`, `ferramentas_contatos.py` e `ferramentas_pendencias.py`. Código movido sem mudança de lógica; nomes, parâmetros, padrões, docstrings, anotações e a máscara LGPD ficaram iguais. O `Dockerfile` copia os módulos novos.
- **Ponte Go:** `main.go` (379 linhas) foi dividido em `main.go`, `eventos.go`, `armazenamento.go`, `nomes.go` e `mensagem.go`, sem mudar lógica. O `RUN ! grep` do Dockerfile e `TestSemChamadasDeEnvio` já varrem `*.go`.
- **Endurecimento do MCP:** conexão com `PRAGMA query_only = ON` além de `mode=ro`; buscas por nome e texto escapam `%`, `_` e `\` (antes, buscar `%` casava tudo).
- **Testes novos:** `test_banco.py` (curingas, `query_only` bloqueando DELETE/DROP/INSERT, `_parse_data`, SPDX em todos os módulos, Dockerfile cobre todos os módulos) e `bridge/armazenamento_test.go` (gravação idempotente, nome e última mensagem, `from_me`, colunas que o MCP lê). `test_sem_ferramenta_de_envio` agora varre todos os módulos.
- Docs: `connectors/whatsapp/AGENTS.md` e mapa do `AGENTS.md` da raiz.

### Conflito previsto com o PR #36

- O #36 muda padrões em `server.py` (ex.: `ler_conversa` de 300 para 100). Como as ferramentas agora estão em `ferramentas_*.py`, o rebase terá conflito de arquivo: reaplique as mudanças de `server.py` no módulo correspondente (`ler_conversa` e `buscar_mensagens` em `ferramentas_consulta.py`; `buscar_conversa_por_telefone` e `listar_contatos` em `ferramentas_contatos.py`; `conversas_sem_resposta` e `preparar_resposta` em `ferramentas_pendencias.py`). Os padrões do #36 não foram replicados aqui.

### Avisos

- Não alterei permissões do `messages.db` (chmod 0600 na ponte): o MCP roda como outro usuário no contêiner e depende de poder ler o arquivo.
- Não acessei a VPS nem rodei a imagem Docker no sandbox.

## Etapa 6: validação final integrada

**Status:** concluída. **Commit:** hash no histórico da branch (`git log -1`).

### Verificações

- `npm run typecheck`, `npm test` (25 arquivos, 414 testes), `npm run build` e `npm run lint:md` (0 problemas) passaram.
- `go vet` e `go test ./...` na ponte do WhatsApp passaram; `python -m pytest -q` em `connectors/whatsapp/mcp`: 70 passaram.
- `git diff origin/main...HEAD`: nenhum `package-lock.json`, `go.sum`, `requirements*.txt`, `.release-please-manifest.json`, `version.txt`, `CHANGELOG.md` de conector ou campo `version` mudou. Em `package.json` só entraram scripts. O `CHANGELOG.md` da raiz é histórico e só ganhou texto. A busca por segredos (tokens, chaves privadas) não achou nada; os CPFs e CNPJs que aparecem nos testes e nas fixtures são fictícios e válidos só pelo dígito verificador.
- A `main` não andou desde a etapa 1: nenhum commit novo em `origin/main` fora da branch.

### Pendências para o mantenedor

- CodeQL: setup padrão (ativo) ou workflow próprio, nunca os dois (ver Desvios da etapa 1).
- Cadastro no bestpractices.dev e badge no `README`.
- Ativar *Allow auto-merge* em *Settings → General*.
- Ruleset com 0 aprovações exigidas: com o `auto-merge.yml`, um PR do mantenedor entra sem revisão humana quando as verificações passam.
- Fatiar `connectors/superlogica-erp/src/tools.ts` só depois que o PR #36 entrar na `main`.
- Conflitos previstos com o PR #36 (aberto): `AGENTS.md`, `tools.ts`/`server.ts` do ERP, README e docs, e os padrões de `server.py` do WhatsApp, agora divididos em `ferramentas_*.py` (mapa na etapa 5). O teto de 900 caracteres nas descrições MCP pode baixar depois.
- Prévias emitidas antes desta branch deixam de valer (o HMAC passou a incluir o identificador). A validade é de minutos.

## Ações manuais do mantenedor

1. **Cadastro no bestpractices.dev.** Depois de cadastrar, insira o badge no lugar do comentário HTML do `README.md`.
2. **Ruleset de `main`.** O ruleset atual tem `required_approving_review_count: 0`. Confira se a regra de revisão está como você quer, porque o `auto-merge.yml` pode fazer merge sem aprovação humana quando as verificações passam.
3. **Allow auto-merge.** Ative em *Settings → General → Pull Requests*. Sem isso, o `gh pr merge --auto` falha.
4. **CodeQL.** Escolha entre o setup padrão (já ativo) e um workflow próprio. Não use os dois.

## Proposta de título e descrição do PR

Título: `chore: adiciona governança open-source, otimiza IA e alinha docs`

PR: título `chore: governança open-source, núcleo seguro e módulos menores no ERP e no WhatsApp`. A descrição resume as seis etapas deste relatório. Como o merge é por squash, o título vira o commit lido pelo release-please.
