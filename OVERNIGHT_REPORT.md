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
- **Badge `bestpractices.dev`:** só há um comentário HTML no `README`. Falta o cadastro em https://www.bestpractices.dev.
- **`docs/IMPORTAR-WHATSAPP.md`:** não há menção à imagem `whatsapp-mcp` na nota histórica. Nada foi alterado.
- **Workflows, push:** ver a seção de push abaixo.

### Coordenação

- PR #33 (escrita no ERP) já está na `main`, então `superlogica-erp/src/escrita/` e `tools.ts` podem ser tocados nas próximas etapas.
- `AGENTS.md` foi editado nesta etapa. A thread paralela "Reduzir consumo de tokens" também mexe em docs. Antes de reabrir o trabalho, convém rebasear sobre esta branch.

## Ações manuais do mantenedor

1. **Cadastro no bestpractices.dev.** Depois de cadastrar, insira o badge no lugar do comentário HTML do `README.md`.
2. **Ruleset de `main`.** O ruleset atual tem `required_approving_review_count: 0`. Confira se a regra de revisão está como você quer, porque o `auto-merge.yml` pode fazer merge sem aprovação humana quando as verificações passam.
3. **Allow auto-merge.** Ative em *Settings → General → Pull Requests*. Sem isso, o `gh pr merge --auto` falha.
4. **CodeQL.** Escolha entre o setup padrão (já ativo) e um workflow próprio. Não use os dois.

## Proposta de título e descrição do PR

Título: `chore: adiciona governança open-source, otimiza IA e alinha docs`

Ainda sem PR: as etapas 2 a 6 vão para a mesma branch antes da revisão.
