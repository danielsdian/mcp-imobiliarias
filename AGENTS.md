# Regras do repositório para agentes de IA

Este arquivo define arquitetura, convenções e limites para assistentes de código (Claude Code, Codex, Copilot, Cursor, Gemini CLI) que trabalham em `mcp-imobiliarias`. Claude Code, Codex e Cursor leem este arquivo nativamente; o Gemini CLI é apontado para ele por `.gemini/settings.json` e o Copilot por `.github/copilot-instructions.md`. Mantenha as regras aqui, não em arquivos específicos de cada ferramenta.

## 1. O que é o projeto

Monorepo de **conectores MCP** (Model Context Protocol) que dão ao Claude **acesso somente leitura** aos sistemas de uma imobiliária. Usa npm workspaces e TypeScript com project references:

| Conector | Pasta | Sistema |
| :---- | :---- | :---- |
| `superlogica-erp` | `connectors/superlogica-erp/src/` | ERP Superlógica Imobiliárias |
| `whatsapp` | `connectors/whatsapp/` | WhatsApp: ponte Go (whatsmeow) que só grava + MCP Python que só lê, com testes e Dockerfiles próprios |

Cada conector Node é um pacote `@mcp-imobiliarias/<conector>` com `src/` (`client.ts`, `tools.ts`, `config.ts`, `server.ts`, `index.ts`), `test/` e `README.md`. O núcleo compartilhado é o pacote `@mcp-imobiliarias/core`, em `packages/core/src/` (`http.ts`, `mask.ts`, `config.ts`, `server.ts`, `stdio.ts`, `tool.ts`). Os conectores importam o núcleo como `@mcp-imobiliarias/core/<arquivo>.js`. Veja [docs/ARQUITETURA.md](docs/ARQUITETURA.md).

**Não junte os conectores** nem faça um importar o cliente do outro: o cruzamento entre sistemas é feito pelo Claude, chamando os dois. Código comum vai para `packages/core/src/`.

## 2. Regras invioláveis

1. **Somente leitura.** Nenhum cliente de dados pode ter método que não seja GET. Todo acesso HTTP de dados passa por `getJson()` em `packages/core/src/http.ts`. Escrita é uma fase futura e exige decisão explícita do mantenedor (veja [docs/ARQUITETURA.md](docs/ARQUITETURA.md#fase-3-planejada-acesso-de-escrita)).
2. **Rotas fixas.** Ferramentas chamam rotas declaradas no código. Nunca crie uma ferramenta que receba URL, caminho ou método vindos do modelo. Identificadores que entram no caminho da URL são validados (`[A-Za-z0-9_-]`).
3. **Máscara LGPD sempre.** Toda resposta passa por `formatResult()` → `maskSensitive()`. Ao adicionar uma fonte com campos sensíveis novos, estenda `packages/core/src/mask.ts` e os testes de `packages/core/test/mask.test.ts`.
4. **Sem segredos no repositório.** Credenciais só por variáveis de ambiente (veja `.env.example`). Não leia `.env` nem `claude_desktop_config.json`. Nunca escreva tokens reais em testes, exemplos ou commits.
5. **Sem armazenamento.** O servidor não guarda dados das fontes (sem cache em disco, banco ou log de respostas). Logs vão para stderr e não incluem conteúdo de respostas. A única exceção é a ponte do WhatsApp, que por natureza guarda a sessão e as mensagens num volume local (veja o [caso de segurança](ASSURANCE_CASE.md#whatsapp)). No WhatsApp, a ponte nunca pode chamar envio, leitura confirmada ou presença, e a máscara fica em `connectors/whatsapp/mcp/mascara.py`.
6. **Sem dados de uma imobiliária específica.** O repositório é público e genérico: nada de domínios, nomes de empresas, telefones, contas, caminhos pessoais ou IDs de licença em arquivos versionados. Use exemplos como `mcp.exemplo.com.br`.
7. **URLs de conectores remotos são credenciais.** Nunca escreva uma URL real de conector (com o segredo do caminho) em arquivos, issues, PRs ou logs.

## 3. Documentação das APIs (consulte, não adivinhe)

- ERP: [especificação oficial no SwaggerHub](https://portal.swaggerhub.com/apis/superlogicaimobi/superlogica-imobiliarias-api/1.0.0) e a API Financeiro (`api.superlogica.net/v2/financeiro`, mesmos tokens). Datas da API sempre em **MM/DD/AAAA**: DD/MM dá erro 500 (as ferramentas convertem com `toSuperlogicaDate()`). Algumas rotas ignoram `itensPorPagina` (ex.: `/caixa`): pagine no conector com `transform`.
- Google Contatos: não há conector próprio; o projeto indica o [MCP oficial da People API](https://developers.google.com/people/v1/configure-mcp-server). Não recrie um conector para algo que já tem MCP oficial adequado.
- MCP: [modelcontextprotocol.io](https://modelcontextprotocol.io) e o SDK `@modelcontextprotocol/sdk`.

## 4. Como adicionar uma ferramenta

1. Para o ERP, acrescente a rota em `READ_ONLY_PATHS` (API Imobiliárias) ou `FINANCEIRO_PATHS` (API Financeiro, com `api: "financeiro"` na ferramenta), em `connectors/superlogica-erp/src/client.ts`, e a especificação em `SUPERLOGICA_TOOLS` (`connectors/superlogica-erp/src/tools.ts`). Um sistema novo ganha um conector novo em `connectors/<conector>/` (veja [CONTRIBUTING.md](CONTRIBUTING.md#novo-conector)).
2. Nome em português, no padrão `verbo_objeto[_fonte]` (`listar_contratos`, `listar_despesas_imoveis_vagos`). A descrição diz o que a ferramenta devolve e quando usá-la.
3. Esquema de entrada com zod, com limites (`max`, `int`, `enum`) e `describe()` em cada campo.
4. Testes com `fetch` simulado: URL e parâmetros enviados, headers de autenticação, formato da resposta e máscara.
5. Atualize a tabela de ferramentas do README do conector, a contagem no [catálogo](README.md), o [CHANGELOG](CHANGELOG.md) e, se mudou variável de ambiente, `.env.example` e [DOCKER.md](DOCKER.md).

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
