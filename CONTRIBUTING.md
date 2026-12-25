# Como contribuir

Obrigado pelo interesse em contribuir com o **mcp-superlogica-imobiliarias**! Correções, novas ferramentas de leitura, melhorias na máscara de dados e na documentação são bem-vindas.

## Antes de começar

- Leia o [README](README.md), a [arquitetura](docs/ARQUITETURA.md) e as regras em [`AGENTS.md`](AGENTS.md#2-regras-invioláveis). Elas valem para pessoas e para assistentes de IA.
- Mudanças grandes (um conector novo, escrita, um transporte novo) começam por uma issue, para combinar a abordagem antes do trabalho.
- **Nunca** use dados reais de clientes, inquilinos ou proprietários em issues, testes ou PRs. Use dados fictícios e CPFs/CNPJs de teste.

## Licença e autoria das contribuições

O projeto é distribuído sob a [GNU AGPL-3.0](LICENSE) e o mantenedor pode oferecer, em paralelo, licenças comerciais (licenciamento duplo). Por isso:

- **Sign-off (DCO) obrigatório:** cada commit precisa da linha `Signed-off-by: Seu Nome <email>` (use `git commit -s`; no editor web do GitHub ela é adicionada automaticamente). Com ela você declara, nos termos do [Developer Certificate of Origin](https://developercertificate.org/), que tem o direito de enviar o código sob a licença do projeto.
- **Assinatura de commit obrigatória:** além do sign-off, o ruleset da `main` só aceita commits com assinatura verificada (GPG, SSH ou S/MIME; veja a [documentação do GitHub](https://docs.github.com/pt/authentication/managing-commit-signature-verification/about-commit-signature-verification)). Sem ela o PR não entra, mesmo com o CI verde.
- **Como o CI confere o DCO:** o job `DCO` (`scripts/conferir-dco.sh`) exige, em todo commit do PR, um `Signed-off-by` com o e-mail do autor ou de quem commitou, e é um check obrigatório do ruleset da `main`. O merge é por squash com a mensagem montada dos commits (`COMMIT_MESSAGES`), o que preserva os sign-offs. O job `DCO (commit na main)` confere, depois de cada merge, que o commit de squash ainda tem um `Signed-off-by` de pessoa; mantenha a linha na mensagem do squash.
- **Isenções (as duas únicas):** (1) PR cujo **autor** é o `dependabot[bot]`: nenhuma pessoa assina esses commits (minor e patch entram por auto-merge quando as verificações passam; os demais o mantenedor mescla à mão); a isenção vale pelo autor do PR, nunca pelo e-mail do commit, que qualquer um pode forjar. (2) PR de release do release-please, **só** se a branch `release-please--*` for deste repositório (PR de fork não herda a isenção): o conteúdo é só versão e changelog gerados. Os commits de merge também são ignorados.
- **Assistentes de IA:** um `Signed-off-by` em nome de uma IA é recusado. O mantenedor (Daniel) autorizou, em 14/12/2026, que agentes de IA assinem em nome dele os commits que fazem neste repositório, e pode revogar a autorização quando quiser. A lista de quem autorizou está em `.github/dco-autorizados.txt` (lida da base do PR, nunca do próprio PR) e a autorização só vale em PR de branch deste repositório: um PR de fork nunca herda a assinatura. Contribuidores externos assinam com a própria identidade, sempre.
- **CLA para contribuições relevantes:** como o sign-off não autoriza relicenciar o código, contribuições além de correções pequenas podem exigir a assinatura de um acordo de licença de contribuidor (CLA), que permite ao mantenedor incluir o código também nas versões com licença comercial. O mantenedor avisa no PR quando for o caso.
<!-- REUSE-IgnoreStart -->
- Arquivos de código começam com `// SPDX-License-Identifier: AGPL-3.0-only`. Mantenha esse cabeçalho em arquivos novos.
<!-- REUSE-IgnoreEnd -->

## Ambiente de desenvolvimento

Requisitos: Node.js 22 ou superior.

```bash
git clone <url-do-seu-fork>
cd mcp-superlogica-imobiliarias
npm ci
npm run typecheck
npm test
npm run build
```

Os testes usam `fetch` simulado e não acessam nenhuma API. Para testar contra APIs reais, copie `.env.example` para `.env` (ignorado pelo Git), preencha com tokens de um usuário **somente leitura** e use o [MCP Inspector](https://github.com/modelcontextprotocol/inspector):

```bash
npx @modelcontextprotocol/inspector node --env-file=.env connectors/superlogica-erp/dist/index.js
```

## Fluxo de contribuição

1. Faça um fork e crie um branch a partir de `main` (`fix/mascara-cnpj`, `feat/ferramenta-repasses`).
2. Siga os [padrões de código](#padrões-de-código).
3. Valide localmente (veja [Testes](#testes-locais-e-no-ci)):

   ```bash
   npm run check && npm run build
   ```

4. Atualize a documentação no mesmo PR: README do conector, catálogo no README da raiz, `.env.example` e `DOCKER.md`. O CHANGELOG não é editado à mão (veja [Versões e releases](#versões-e-releases)).
5. Faça commits assinados e com sign-off (`git commit -S -s`, veja [DCO](#licença-e-autoria-das-contribuições)).
6. Abra o PR para `main` com título no padrão [Conventional Commits](https://www.conventionalcommits.org/pt-br/) (`feat: …`, `fix: …`) e preencha o modelo.

## Padrões de código

| Área | Padrão |
| :---- | :---- |
| TypeScript | Estrito (`tsconfig.base.json`), módulos ES, 2 espaços (`.editorconfig`), `npm run typecheck` sem erros |
| Segurança | Leitura só por GET, escrita só em `escrita/` (prévia, confirmação, auditoria), rotas fixas, zod com limites ([`AGENTS.md`](AGENTS.md#2-regras-invioláveis)) |
<!-- REUSE-IgnoreStart -->
| Arquivos | Código novo começa com `SPDX-License-Identifier: AGPL-3.0-only`; Markdown passa no `npm run lint:md` |
<!-- REUSE-IgnoreEnd -->
| Idioma | Textos ao usuário e descrições de ferramentas em português; issues e PRs em português ou inglês |

O estilo é conferido no CI (job `estilo`) e bloqueia o merge: [Biome](https://biomejs.dev) (`biome.json`) em TypeScript e JavaScript. Para corrigir localmente, rode `npm run format`; para só conferir, `npm run lint`.
O build dos pacotes `.mcpb` é repetível: o job `build repetível (.mcpb)` compila duas vezes do zero, em pastas diferentes, e falha se os SHA-256 diferirem. Localmente: `scripts/conferir-build-repetivel.sh`. Se mexer em `scripts/empacotar-mcpb.mjs`, não dependa de ordem do sistema de arquivos, de datas nem de caminhos absolutos.
A cobertura é medida no job `cobertura (instruções e ramos)`: TypeScript (vitest, v8), conferida por `scripts/conferir-cobertura.mjs`. O job falha abaixo de **90%** das instruções ou **80%** dos ramos. Localmente: `npm run coverage`.

## Testes locais e no CI

| Comando | O que roda |
| :---- | :---- |
| `npm run check` | Typecheck, Vitest (núcleo e conector, com `fetch` simulado), lint de Markdown e conferência de [`docs/INTERFACES.md`](docs/INTERFACES.md) |
| `npm run test:core`, `test:erp` | Testes de um pacote |

O CI ([`ci.yml`](.github/workflows/ci.yml)) roda o mesmo em todo PR (Node 22, 24 e 26), mais o build das extensões `.mcpb` e das imagens. **Interpretar:** um job vermelho bloqueia o merge; abra o job e procure a primeira linha `FAIL` (Vitest), que mostra o teste e o valor esperado. O teste de arquitetura (`packages/core/test/arquitetura.test.ts`) falha com a lista de arquivos que quebram uma regra (SPDX, isolamento, Dockerfiles, segredos).

### Avaliação TDQS das definições

O [`scripts/exportar-tools.mjs`](scripts/exportar-tools.mjs) exporta as definições das ferramentas (depois de `npm run build`). Sem `--tdqs` ele é local e offline; com `--tdqs`, roda o `tdqs lint` (local) e a nota completa no [tdqs.dev](https://tdqs.dev) com o [`mcp-tdqs`](https://github.com/glama-ai/tdqs) fixado no `package.json`. A chave vem só da variável `TDQS_API_KEY`, e a conta tem 30 avaliações por dia, divididas com os outros repositórios da família.

```bash
npm run build
export TDQS_API_KEY=...   # chave do tdqs.dev (nunca passe na linha de comando)
node scripts/exportar-tools.mjs superlogica-erp --tdqs                   # 33 ferramentas de leitura
node scripts/exportar-tools.mjs superlogica-erp --tdqs --com-escrita     # 77, com as de escrita
node scripts/exportar-tools.mjs todos --tdqs --relatorio
node scripts/exportar-tools.mjs superlogica-erp --tdqs --tdqs-comparar=.tdqs/superlogica-erp-read-only-<data>.json
```

Os resultados ficam em `.tdqs/` (fora do git): um JSON por conector, com o recorte nos metadados (conector, modo `read-only` ou `com-escrita`, total de ferramentas, data e versão do `mcp-tdqs`), mais as definições avaliadas e um resumo em Markdown. A comparação só aceita um arquivo do mesmo recorte. Se um conector falhar (rede, cota, chave ou ambiente), os outros são avaliados e o script termina com código 1.

No GitHub, o workflow [`tdqs.yml`](.github/workflows/tdqs.yml) usa o secret `TDQS_API_KEY`: roda no push na `main` só para os conectores cujas definições mudaram, ou sob demanda, e publica o resumo na execução e os arquivos como artifact. O exportador e o workflow cobrem o `superlogica-erp`.

```bash
gh workflow run tdqs.yml -f conector=superlogica-erp -f com_escrita=true
gh run watch
```

## Versões e releases

O conector e o núcleo têm versão própria ([SemVer](https://semver.org/lang/pt-BR/)), calculada pelo [release-please](https://github.com/googleapis/release-please) a partir dos títulos dos PRs (o merge é por squash):

- `feat(erp): ...` sobe a versão menor; `fix(...)` e `deps(...)` sobem a de correção; `docs`, `ci`, `chore`, `test` e `refactor` não geram release.
- O núcleo (`packages/core`) tem versão própria. Quando ele sai, o plugin `node-workspace` sobe a versão de correção do `superlogica-erp`, e o workflow de release publica o núcleo no npm como `@danielsdian/mcp-core` (trusted publishing, com proveniência); os conectores dos outros repositórios recebem a versão nova pelo Dependabot. Mudança só em `docker/` não gera release (sai na imagem `nightly`).
- A cada merge na `main`, o workflow [`release.yml`](.github/workflows/release.yml) atualiza um PR de release com as próximas versões e os CHANGELOGs. O mantenedor decide quando fazer o merge dele.
- O merge do PR de release cria as tags (`superlogica-erp-vX.Y.Z`, `core-vX.Y.Z`), a release do conector no GitHub e as imagens com as tags `X.Y.Z`, `X.Y`, `X` e `latest`. A release `core-vX.Y.Z` é publicada no GitHub com o mesmo `.tgz` enviado ao npm, SBOM, VEX e proveniência, sem virar a release "Latest". Veja [DOCKER.md](DOCKER.md#tags-da-imagem).
- O PR de release, as tags e as releases são criados pela GitHub App do projeto (secrets `RELEASE_PLEASE_APP_ID` e `RELEASE_PLEASE_APP_PRIVATE_KEY`). O secret `RELEASE_PLEASE_TOKEN` (token *fine-grained* só deste repositório, com **Contents**, **Pull requests** e **Workflows** em leitura e escrita) é usado pelos workflows de auto-merge: com o `GITHUB_TOKEN`, o merge automático não dispara Releases, Imagens Docker nem CI na `main`. Para os PRs do Dependabot, cadastre o mesmo token também em *Secrets > Dependabot*.

## Novo conector

Sistema novo ganha repositório próprio, no modelo de [mcp-google-contatos](https://github.com/danielsdian/mcp-google-contatos) ou [mcp-scaza](https://github.com/danielsdian/mcp-scaza): conector em TypeScript que instala o núcleo pelo npm (`"@mcp-imobiliarias/core": "npm:@danielsdian/mcp-core@<versão exata>"`), com os mesmos workflows e as regras de [`AGENTS.md`](AGENTS.md#2-regras-invioláveis) ([ADR 0006](docs/adr/0006-cisao-do-monorepo.md)). Abra uma issue antes, para combinar o nome e o escopo.

## Política de testes (obrigatória)

- **Toda funcionalidade nova** vem com testes automatizados no mesmo PR; toda ferramenta confere a URL chamada, os parâmetros, o header de autenticação e o formato da resposta.
- **Toda correção de bug** vem com um teste que falha sem a correção.
- Todo campo sensível novo tem teste de máscara em `packages/core/test/mask.test.ts`.
- PR sem teste para código novo não é aceito, salvo mudança só de documentação ou configuração, justificada no PR.
- O CI roda typecheck, testes, build e lint de Markdown em todo PR e bloqueia o merge se algo falhar.

## Revisão

O mantenedor é o dono de todo o código (veja [`CODEOWNERS`](.github/CODEOWNERS) e [GOVERNANCE.md](GOVERNANCE.md)), e o ruleset da `main` não exige aprovação. Como o PR entra depende de quem o abriu:

- **Contribuidores externos:** o mantenedor revisa e faz o merge.
- **Conta do mantenedor (inclusive PRs abertos nela por agentes):** o [`auto-merge.yml`](.github/workflows/auto-merge.yml) liga o auto-merge (squash), e o PR entra quando as verificações obrigatórias passam. Rascunhos ficam de fora até serem marcados como prontos.
- **Dependabot:** o [`dependabot-auto-merge.yml`](.github/workflows/dependabot-auto-merge.yml) liga o auto-merge só em atualizações minor e patch; major, e atualizações sem versão (só o digest de uma imagem), o mantenedor revisa e mescla.
- **PRs de release:** o mantenedor faz o merge à mão.

O ruleset também exige o branch em dia com a `main` e as conversas do PR resolvidas. Um PR está pronto quando:

- **O CI está verde** no último commit.
- **É seguro:** leitura só por GET; escrita só com rotas fixas, prévia, confirmação e auditoria; não enfraquece a máscara, não registra dados das respostas e não introduz segredos (veja o [caso de segurança](ASSURANCE_CASE.md)).
- **Está completo:** testes e documentação acompanham a mudança, e o título do PR segue Conventional Commits.
- **É focado:** um assunto por PR.

## Dependências

- Prefira a biblioteca padrão do Node e as dependências já usadas (`@modelcontextprotocol/server`, `zod`). Toda dependência nova precisa de justificativa no PR e licença compatível com a AGPL-3.0 (MIT, BSD, Apache-2.0, ISC e similares servem).
- A imagem Docker é publicada no GHCR pelo workflow `docker.yml` a cada merge na `main` (`nightly`) e a cada release do conector. Há uma imagem por conector (`ghcr.io/<dono>/mcp-superlogica-imobiliarias/<conector>`). Em PRs que mexem no código ou em `docker/`, o mesmo workflow só verifica o build.
- O Dependabot (.github/dependabot.yml) propõe atualizações semanais de npm, GitHub Actions e das imagens Docker.
- O workflow `dependency-review.yml` bloqueia PRs que adicionem dependência com vulnerabilidade moderada ou maior, e o OpenSSF Scorecard (`scorecard.yml`) avalia as práticas de segurança do repositório toda semana.

## Governança e mantenedores

O projeto tem um **mantenedor único**, [@danielsdian](https://github.com/danielsdian), que decide a direção, revisa as contribuições de fora, faz o merge delas e dos PRs de release, trata os relatos de segurança e é, no dia a dia, o único com acesso a recursos sensíveis (administração do repositório, secrets, relatos privados e publicação no GHCR). Uma pessoa de confiança tem um arranjo de continuidade para o caso de o mantenedor ficar indisponível; ela não revisa PRs. Contribuidores enviam issues e PRs; assistentes de IA trabalham sob direção humana e nunca fazem merge. Papéis, decisões e continuidade: [GOVERNANCE.md](GOVERNANCE.md).

## Reportar bugs e sugerir melhorias

- **Bugs:** abra uma issue com o modelo [Relatar bug](https://github.com/danielsdian/mcp-superlogica-imobiliarias/issues/new?template=bug_report.yml). Inclua a versão, a ferramenta e a mensagem de erro, **sem tokens nem dados pessoais**.
- **Ideias e novas ferramentas:** use o modelo [Sugerir melhoria](https://github.com/danielsdian/mcp-superlogica-imobiliarias/issues/new?template=feature_request.yml).
- **Falhas de segurança:** não abra issue pública; siga a [Política de Segurança](SECURITY.md).

## Código de conduta

Este projeto segue o [Código de Conduta](CODE_OF_CONDUCT.md). Ao participar, você concorda em mantê-lo.
