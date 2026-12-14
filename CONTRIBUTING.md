# Como contribuir

Obrigado pelo interesse em contribuir com o **mcp-imobiliarias**! Correções, novas ferramentas de leitura, melhorias na máscara de dados e na documentação são bem-vindas.

## Antes de começar

- Leia o [README](README.md), a [arquitetura](docs/ARQUITETURA.md) e as regras em [`AGENTS.md`](AGENTS.md#2-regras-invioláveis). Elas valem para pessoas e para assistentes de IA.
- Mudanças grandes (um conector novo, escrita, um transporte novo) começam por uma issue, para combinar a abordagem antes do trabalho.
- **Nunca** use dados reais de clientes, inquilinos ou proprietários em issues, testes ou PRs. Use dados fictícios e CPFs/CNPJs de teste.

## Licença e autoria das contribuições

O projeto é distribuído sob a [GNU AGPL-3.0](LICENSE) e o mantenedor pode oferecer, em paralelo, licenças comerciais (licenciamento duplo). Por isso:

- **Sign-off (DCO) obrigatório:** cada commit precisa da linha `Signed-off-by: Seu Nome <email>` (use `git commit -s`; no editor web do GitHub ela é adicionada automaticamente). Com ela você declara, nos termos do [Developer Certificate of Origin](https://developercertificate.org/), que tem o direito de enviar o código sob a licença do projeto.
- **CLA para contribuições relevantes:** como o sign-off não autoriza relicenciar o código, contribuições além de correções pequenas podem exigir a assinatura de um acordo de licença de contribuidor (CLA), que permite ao mantenedor incluir o código também nas versões com licença comercial. O mantenedor avisa no PR quando for o caso.
- Arquivos de código começam com `// SPDX-License-Identifier: AGPL-3.0-only`. Mantenha esse cabeçalho em arquivos novos.

## Ambiente de desenvolvimento

Requisitos: Node.js 22 ou superior.

```bash
git clone <url-do-seu-fork>
cd mcp-imobiliarias
npm install
npm run typecheck
npm test
npm run build
```

Os testes usam `fetch` simulado e não acessam nenhuma API. Para testar contra APIs reais, copie `.env.example` para `.env` (ignorado pelo Git), preencha com tokens de um usuário **somente leitura** e use o [MCP Inspector](https://github.com/modelcontextprotocol/inspector):

```bash
npx @modelcontextprotocol/inspector node --env-file=.env connectors/superlogica-erp/dist/index.js   # ou outro conector
```

## Fluxo de contribuição

1. Faça um fork e crie um branch a partir de `main` (`fix/mascara-cnpj`, `feat/ferramenta-repasses`).
2. Siga as convenções:
   - **TypeScript estrito**, módulos ES, indentação de 2 espaços (veja `.editorconfig`).
   - Leitura **só por GET**, escrita só pelo módulo `escrita/` (com prévia, confirmação e auditoria), rotas fixas e esquemas zod com limites (detalhes em [`AGENTS.md`](AGENTS.md#4-como-adicionar-uma-ferramenta)).
   - Textos para o usuário e descrições de ferramentas em **português**.
3. Valide localmente:

   ```bash
   npm run typecheck && npm test && npm run build
   npm run lint:md
   ```

4. Atualize a documentação no mesmo PR: README do conector, catálogo no README da raiz, `.env.example` e `DOCKER.md`. O CHANGELOG não é editado à mão (veja [Versões e releases](#versões-e-releases)).
5. Abra o PR para `main` com título no padrão [Conventional Commits](https://www.conventionalcommits.org/pt-br/) (`feat: …`, `fix: …`) e preencha o modelo.

## Versões e releases

Cada conector tem versão própria ([SemVer](https://semver.org/lang/pt-BR/)), calculada pelo [release-please](https://github.com/googleapis/release-please) a partir dos títulos dos PRs (o merge é por squash):

- `feat(erp): ...` sobe a versão menor; `fix(...)` e `deps(...)` sobem a de correção; `docs`, `ci`, `chore`, `test` e `refactor` não geram release.
- O núcleo (`packages/core`) tem versão própria. Quando ele sai, o plugin `node-workspace` sobe a versão de correção do `superlogica-erp` e do `google-contatos`, que dependem dele. Mudança só em `docker/` não gera release (sai na imagem `nightly`).
- A cada merge na `main`, o workflow [`release.yml`](.github/workflows/release.yml) atualiza um PR de release com as próximas versões e os CHANGELOGs. O mantenedor decide quando fazer o merge dele.
- O merge do PR de release cria as tags (`superlogica-erp-vX.Y.Z`, `google-contatos-vX.Y.Z`, `whatsapp-vX.Y.Z`), as releases no GitHub e as imagens com as tags `X.Y.Z`, `X.Y`, `X` e `latest`. Veja [DOCKER.md](DOCKER.md#tags-da-imagem).
- O secret `RELEASE_PLEASE_TOKEN` (token *fine-grained* só deste repositório, com **Contents**, **Pull requests** e **Workflows** em leitura e escrita) cria o PR de release e liga o auto-merge. Com o `GITHUB_TOKEN`, o PR de release fica sem checks e o merge automático não dispara Releases, Imagens Docker nem CI na `main`. Para os PRs do Dependabot, cadastre o mesmo token também em *Secrets > Dependabot*.

## Novo conector

Um conector novo em Node segue o formato dos existentes:

1. Crie `connectors/<conector>/` com `package.json` (`@mcp-imobiliarias/<conector>`, `bin` apontando para `dist/index.js`, dependência de `@mcp-imobiliarias/core`), `tsconfig.json` (estende `tsconfig.base.json` e referencia `packages/core`), `src/`, `test/` e `README.md`.
2. Adicione o caminho em `workspaces` e em `references` (`tsconfig.json` da raiz) e o `package.json` do conector na lista de `COPY` do [`docker/node.Dockerfile`](docker/node.Dockerfile).
3. Acrescente o conector à matriz de [`docker.yml`](.github/workflows/docker.yml) (job `matriz`), aos `packages` de [`release-please-config.json`](release-please-config.json) e ao [`.release-please-manifest.json`](.release-please-manifest.json) (versão inicial `0.0.0`), a um job de imagens em [`release.yml`](.github/workflows/release.yml), ao catálogo do [README](README.md), ao [`.env.example`](.env.example) e ao exemplo do [DOCKER.md](DOCKER.md).

Conectores em outra linguagem (como o do WhatsApp, em Go e Python) ficam em `connectors/<conector>/` com Dockerfile e testes próprios, e precisam cumprir as mesmas regras de [`AGENTS.md`](AGENTS.md#2-regras-invioláveis).

## Política de testes

- Toda ferramenta nova tem teste que confere a URL chamada, os parâmetros, o header de autenticação e o formato da resposta.
- Todo campo sensível novo tem teste de máscara em `packages/core/test/mask.test.ts`.
- Correções de bug vêm com um teste que falha sem a correção.
- O CI roda typecheck, testes, build e lint de Markdown em todo PR e bloqueia o merge se algo falhar.

## Revisão

Todo PR é revisado pelo mantenedor (veja [`CODEOWNERS`](.github/CODEOWNERS) e [GOVERNANCE.md](GOVERNANCE.md)). Um PR está pronto quando:

- **O CI está verde** no último commit.
- **É seguro:** leitura só por GET; escrita só com rotas fixas, prévia, confirmação e auditoria; não enfraquece a máscara, não registra dados das respostas e não introduz segredos (veja o [caso de segurança](ASSURANCE_CASE.md)).
- **Está completo:** testes e documentação acompanham a mudança, e o título do PR segue Conventional Commits.
- **É focado:** um assunto por PR.

## Dependências

- Prefira a biblioteca padrão do Node e as dependências já usadas (`@modelcontextprotocol/server`, `zod`). Toda dependência nova precisa de justificativa no PR e licença compatível com a AGPL-3.0 (MIT, BSD, Apache-2.0, ISC e similares servem).
- A imagem Docker é publicada no GHCR pelo workflow `docker.yml` a cada merge na `main` (`nightly`) e a cada release do conector. Há uma imagem por conector (`ghcr.io/<dono>/mcp-imobiliarias/<conector>`). Em PRs que mexem no código ou em `docker/`, o mesmo workflow só verifica o build.
- O Dependabot (`.github/dependabot.yml`) propõe atualizações semanais de npm, GitHub Actions e da imagem Docker. As GitHub Actions ficam fixadas por SHA completo. Atualizações minor e patch entram sozinhas (auto-merge) depois que as verificações passam; major fica para revisão.
- O workflow `dependency-review.yml` bloqueia PRs que adicionem dependência com vulnerabilidade moderada ou maior, e o OpenSSF Scorecard (`scorecard.yml`) avalia as práticas de segurança do repositório toda semana.

## Reportar bugs e sugerir melhorias

- **Bugs:** abra uma issue com o modelo [Relatar bug](https://github.com/danielsdian/mcp-imobiliarias/issues/new?template=bug_report.yml). Inclua a versão, a ferramenta e a mensagem de erro, **sem tokens nem dados pessoais**.
- **Ideias e novas ferramentas:** use o modelo [Sugerir melhoria](https://github.com/danielsdian/mcp-imobiliarias/issues/new?template=feature_request.yml).
- **Falhas de segurança:** não abra issue pública; siga a [Política de Segurança](SECURITY.md).

## Código de conduta

Este projeto segue o [Código de Conduta](.github/CODE_OF_CONDUCT.md). Ao participar, você concorda em mantê-lo.
