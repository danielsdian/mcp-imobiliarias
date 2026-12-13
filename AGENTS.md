# Regras do repositório para agentes de IA

Este arquivo define arquitetura, convenções e limites para assistentes de código (Claude Code, Codex, Copilot, Cursor, Gemini CLI) que trabalham em `superlogica-imobiliarias-mcp`. Claude Code, Codex e Cursor leem este arquivo nativamente; o Gemini CLI é apontado para ele por `.gemini/settings.json` e o Copilot por `.github/copilot-instructions.md`. Mantenha as regras aqui, não em arquivos específicos de cada ferramenta.

## 1. O que é o projeto

Monorepo TypeScript com **três servidores MCP** (Model Context Protocol) que dão ao Claude **acesso somente leitura** aos sistemas de uma imobiliária:

| Servidor | Pasta | Sistema |
| :---- | :---- | :---- |
| `superlogica-erp` | `src/erp/` | ERP Superlógica Imobiliárias |
| `superlogica-crm` | `src/crm/` | CRM Superlógica (Arbo Imóveis): imóveis e leads |
| `google-contatos` | `src/google/` | Google Contatos (People API) |

Cada pasta tem `client.ts`, `tools.ts`, `config.ts`, `server.ts` e `index.ts`. O núcleo compartilhado fica em `src/core/` (`http.ts`, `mask.ts`, `config.ts`, `server.ts`, `stdio.ts`, `tool.ts`). Veja [docs/ARQUITETURA.md](docs/ARQUITETURA.md).

**Não junte os servidores** nem faça um importar o cliente do outro: o cruzamento entre sistemas é feito pelo Claude, chamando os dois. Código comum vai para `src/core/`.

## 2. Regras invioláveis

1. **Somente leitura.** Nenhum cliente de dados pode ter método que não seja GET. Todo acesso HTTP de dados passa por `getJson()` em `src/core/http.ts`. O único POST permitido é a troca do refresh token em `oauth2.googleapis.com` (`src/google/client.ts`). Escrita é uma fase futura e exige decisão explícita do mantenedor (veja [docs/ARQUITETURA.md](docs/ARQUITETURA.md#fase-3-planejada-acesso-de-escrita)).
2. **Rotas fixas.** Ferramentas chamam rotas declaradas no código. Nunca crie uma ferramenta que receba URL, caminho ou método vindos do modelo. Identificadores que entram no caminho da URL são validados (`[A-Za-z0-9_-]`).
3. **Máscara LGPD sempre.** Toda resposta passa por `formatResult()` → `maskSensitive()`. Ao adicionar uma fonte com campos sensíveis novos, estenda `src/core/mask.ts` e os testes de `test/mask.test.ts`.
4. **Sem segredos no repositório.** Credenciais só por variáveis de ambiente (veja `.env.example`). Não leia `.env` nem `claude_desktop_config.json`. Nunca escreva tokens reais em testes, exemplos ou commits.
5. **Sem armazenamento.** O servidor não guarda dados das fontes (sem cache em disco, banco ou log de respostas). Logs vão para stderr e não incluem conteúdo de respostas.
6. **Sem dados de uma imobiliária específica.** O projeto é genérico: nada de domínios, nomes, caminhos pessoais ou IDs de licença em arquivos versionados. Use exemplos como `mcp.exemplo.com.br`.

## 3. Documentação das APIs (consulte, não adivinhe)

- ERP: [especificação oficial no SwaggerHub](https://portal.swaggerhub.com/apis/superlogicaimobi/superlogica-imobiliarias-api/1.0.0). Datas da API em **MM/DD/AAAA** (as ferramentas convertem com `toSuperlogicaDate()`).
- CRM: [API de imóveis](https://documenter.getpostman.com/view/17050484/UVBzpAZ8) e [API de leads](https://documenter.getpostman.com/view/20302231/Uz5CNeHd). Filtros via parâmetro `search` em JSON; paginação `page`/`perPage` (máximo 100).
- Google: [People API](https://developers.google.com/people/api/rest), escopo `contacts.readonly`.
- MCP: [modelcontextprotocol.io](https://modelcontextprotocol.io) e o SDK `@modelcontextprotocol/sdk`.

## 4. Como adicionar uma ferramenta

1. Para o ERP, acrescente a rota em `READ_ONLY_PATHS` (`src/erp/client.ts`) e a especificação em `SUPERLOGICA_TOOLS` (`src/erp/tools.ts`). Para o CRM e o Google, adicione o método no `client.ts` e a ferramenta no `tools.ts` da pasta. Um sistema novo ganha uma pasta nova em `src/`, com entrada em `package.json` (`bin`) e serviço no exemplo do [DOCKER.md](DOCKER.md).
2. Nome em português, no padrão `verbo_objeto[_fonte]` (`listar_contratos`, `buscar_imoveis_crm`). A descrição diz o que a ferramenta devolve e quando usá-la.
3. Esquema de entrada com zod, com limites (`max`, `int`, `enum`) e `describe()` em cada campo.
4. Testes com `fetch` simulado: URL e parâmetros enviados, headers de autenticação, formato da resposta e máscara.
5. Atualize a tabela de ferramentas do [README](README.md), o [CHANGELOG](CHANGELOG.md) e, se mudou variável de ambiente, `.env.example` e [DOCKER.md](DOCKER.md).

## 5. Validação

Antes de concluir qualquer mudança, rode:

```bash
npm run typecheck && npm test && npm run build
npm run lint:md
```

O CI (`.github/workflows/ci.yml`) roda as mesmas verificações em Node 22 e 24.

## 6. Commits e PRs

- Títulos no padrão [Conventional Commits](https://www.conventionalcommits.org/pt-br/) (`feat:`, `fix:`, `docs:`, `ci:`, `deps:`).
- Um assunto por PR, preenchendo o modelo de PR. Agentes nunca fazem merge; toda mudança passa por revisão humana.
- Registre mudanças visíveis ao usuário na seção `Não lançado` do [CHANGELOG](CHANGELOG.md).
