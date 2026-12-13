# Como contribuir

Obrigado pelo interesse em contribuir com o **Superlógica Imobiliárias MCP**! Correções, novas ferramentas de leitura, melhorias na máscara de dados e na documentação são bem-vindas.

## Antes de começar

- Leia o [README](README.md), a [arquitetura](docs/ARQUITETURA.md) e as regras em [`AGENTS.md`](AGENTS.md#2-regras-invioláveis). Elas valem para pessoas e para assistentes de IA.
- Mudanças grandes (um servidor novo, escrita, um transporte novo) começam por uma issue, para combinar a abordagem antes do trabalho.
- **Nunca** use dados reais de clientes, inquilinos ou proprietários em issues, testes ou PRs. Use dados fictícios e CPFs/CNPJs de teste.

## Ambiente de desenvolvimento

Requisitos: Node.js 22 ou superior.

```bash
git clone <url-do-seu-fork>
cd superlogica-imobiliarias-mcp
npm install
npm run typecheck
npm test
npm run build
```

Os testes usam `fetch` simulado e não acessam nenhuma API. Para testar contra APIs reais, copie `.env.example` para `.env` (ignorado pelo Git), preencha com tokens de um usuário **somente leitura** e use o [MCP Inspector](https://github.com/modelcontextprotocol/inspector):

```bash
npx @modelcontextprotocol/inspector node --env-file=.env dist/erp/index.js   # ou dist/crm, dist/google
```

## Fluxo de contribuição

1. Faça um fork e crie um branch a partir de `main` (`fix/mascara-cnpj`, `feat/ferramenta-repasses`).
2. Siga as convenções:
   - **TypeScript estrito**, módulos ES, indentação de 2 espaços (veja `.editorconfig`).
   - **Somente GET**, rotas fixas e esquemas zod com limites (detalhes em [`AGENTS.md`](AGENTS.md#4-como-adicionar-uma-ferramenta)).
   - Textos para o usuário e descrições de ferramentas em **português**.
3. Valide localmente:

   ```bash
   npm run typecheck && npm test && npm run build
   npm run lint:md
   ```

4. Atualize a documentação no mesmo PR: tabela de ferramentas do README, `.env.example`, `DOCKER.md` e a seção `Não lançado` do [CHANGELOG](CHANGELOG.md).
5. Abra o PR para `main` com título no padrão [Conventional Commits](https://www.conventionalcommits.org/pt-br/) (`feat: …`, `fix: …`) e preencha o modelo.

## Política de testes

- Toda ferramenta nova tem teste que confere a URL chamada, os parâmetros, o header de autenticação e o formato da resposta.
- Todo campo sensível novo tem teste de máscara em `test/mask.test.ts`.
- Correções de bug vêm com um teste que falha sem a correção.
- O CI roda typecheck, testes, build e lint de Markdown em todo PR e bloqueia o merge se algo falhar.

## Revisão

Todo PR é revisado pelo mantenedor (veja [`CODEOWNERS`](.github/CODEOWNERS) e [GOVERNANCE.md](GOVERNANCE.md)). Um PR está pronto quando:

- **O CI está verde** no último commit.
- **É seguro:** continua somente leitura, não enfraquece a máscara, não registra dados das respostas e não introduz segredos (veja o [caso de segurança](ASSURANCE_CASE.md)).
- **Está completo:** testes, documentação e CHANGELOG acompanham a mudança.
- **É focado:** um assunto por PR.

## Dependências

- Prefira a biblioteca padrão do Node e as dependências já usadas (`@modelcontextprotocol/sdk`, `zod`). Toda dependência nova precisa de justificativa no PR e licença compatível.
- A imagem Docker é publicada no GHCR pelo workflow `docker.yml` a cada merge na `main` e a cada tag `vX.Y.Z`. Em PRs que mexem no código ou no `Dockerfile`, o mesmo workflow só verifica o build.
- O Dependabot (`.github/dependabot.yml`) propõe atualizações semanais de npm, GitHub Actions e da imagem Docker. As GitHub Actions ficam fixadas por SHA completo.

## Reportar bugs e sugerir melhorias

- **Bugs:** abra uma issue com o modelo [Relatar bug](https://github.com/danielsdian/superlogica-imobiliarias-mcp/issues/new?template=bug_report.yml). Inclua a versão, a ferramenta e a mensagem de erro, **sem tokens nem dados pessoais**.
- **Ideias e novas ferramentas:** use o modelo [Sugerir melhoria](https://github.com/danielsdian/superlogica-imobiliarias-mcp/issues/new?template=feature_request.yml).
- **Falhas de segurança:** não abra issue pública; siga a [Política de Segurança](SECURITY.md).

## Código de conduta

Este projeto segue o [Código de Conduta](CODE_OF_CONDUCT.md). Ao participar, você concorda em mantê-lo.
