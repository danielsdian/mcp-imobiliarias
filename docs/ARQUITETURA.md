# Arquitetura

As decisões duráveis desta arquitetura estão registradas em [docs/adr/](adr/README.md).

## Visão geral

O repositório é um **monorepo de conectores MCP** independentes (npm workspaces + TypeScript project references) com um núcleo compartilhado:

```text
packages/
  core/                  @mcp-imobiliarias/core: http.ts (GET), mask.ts (LGPD), config.ts, server.ts (fábrica MCP), entrada.ts (stdio ou HTTP), http-server.ts, oauth.ts, escrita.ts, tool.ts
connectors/
  superlogica-erp/       → API Superlógica Imobiliárias
  google-contatos/       → Google People API (agenda e comparação com o ERP)
  whatsapp/              → ponte whatsmeow (Go, bridge/) + MCP somente leitura (Python, mcp/)
  scaza/                 → API de integração da Scaza (débitos e inconsistências das contas), somente leitura
docker/
  node.Dockerfile        imagem de um conector Node (ARG CONNECTOR)
  whisper.Dockerfile     servidor de transcrição opcional do WhatsApp
test-utils/              fetch simulado compartilhado pelos testes
```

Cada conector Node é um pacote próprio com `src/client.ts` (acesso à API), `src/tools.ts` (ferramentas MCP; no ERP, junta `src/ferramentas/`), `src/config.ts` (variáveis de ambiente), `src/server.ts` (monta o servidor), `src/index.ts` (entrada stdio ou HTTP), `test/` e `README.md`. `npm run build` (`tsc -b`) compila o núcleo e depois cada conector em `connectors/<conector>/dist/`. Cada conector tem a própria imagem Docker (`ghcr.io/<dono>/<repositório>/<conector>`, hoje `ghcr.io/danielsdian/mcp-superlogica-imobiliarias/<conector>`), gerada pelo mesmo Dockerfile com `--build-arg CONNECTOR=<conector>`.

| Servidor | Cliente | Autenticação | Rotas |
| :---- | :---- | :---- | :---- |
| `superlogica-erp` | `connectors/superlogica-erp/src/client.ts` | headers `app_token` + `access_token` (iguais nas APIs Imobiliárias e Financeiro) | listas fixas `READ_ONLY_PATHS` e `FINANCEIRO_PATHS` |
| `google-contatos` | `connectors/google-contatos/src/client.ts` | OAuth 2.0, refresh token, escopo `contacts.readonly` | métodos fixos da People API |
| `scaza` | `connectors/scaza/src/client.ts` | `POST /logar` com usuário e senha; token em memória no header `token-auth`, refeito uma vez em 401/403 | GET em rotas fixas e `ROTAS_POST` (`/logar`, `/consultar-debitos`, `/obter-inconsistencias`) |

Todos usam o mesmo `getJson()` de `packages/core/src/http.ts`, que só faz GET. As outras chamadas HTTP são a troca do refresh token do Google por um access token (POST numa URL fixa do OAuth, sem dados de contatos) e os três `POST` de leitura da Scaza, que só oferece login, débitos e inconsistências assim ([ADR 0005](adr/0005-scaza-post-de-leitura-em-rotas-fixas.md)). Identificadores que entram no caminho da URL são validados (`[A-Za-z0-9_-]`) para que um argumento não mude a rota chamada.

### Por que conectores separados

| Motivo | Efeito |
| :---- | :---- |
| Credenciais e permissões diferentes por sistema | Cada servidor recebe só os próprios tokens; um vazamento ou erro fica restrito a um sistema |
| Ligar e desligar por sistema | No Claude, cada servidor aparece e é habilitado separadamente |
| Escrita isolada por conector | Cada conector liga a própria escrita com variável e token próprios; um problema na escrita de um sistema não afeta os outros |
| Menos ferramentas por servidor | O modelo escolhe melhor entre 10 ferramentas do que entre as mais de 30 de leitura do ERP |

### Economia de tokens

A lista de ferramentas vai para o modelo em toda conversa, e cada resposta ocupa o contexto. Por isso: descrições curtas e sem repetir as instruções do servidor; um parâmetro (`papel`, `tipo`, `detalhado`) em vez de ferramentas quase iguais; colunas principais e paginação por padrão. O núcleo tira da listagem o que só gasta tokens (`$schema`, os limites de inteiro seguro que o zod põe em todo `.int()`, `additionalProperties` e `propertyNames` que só repetem o padrão do JSON Schema, o título repetido nas anotações) e, quando uma lista passa de `MCP_MAX_RESPONSE_CHARS` (padrão 40 mil caracteres), corta em registros inteiros e diz quantos ficaram de fora. O `structuredContent` das ferramentas com `outputSchema` é cortado nos mesmos registros e leva o mesmo aviso. O `outputSchema` é um objeto tolerante (aceita chaves a mais), porque o cliente MCP valida o `structuredContent` contra ele; se a API devolver um formato inesperado, o `structuredContent` traz só um aviso e o texto segue com a resposta.

O núcleo compartilhado garante que máscara, limites e tratamento de erro sejam iguais em todos os conectores Node. Conectores em outra linguagem (WhatsApp) reimplementam as mesmas garantias e têm testes próprios.

### Cruzamento entre sistemas

Não há código que junte sistemas: com vários conectores ligados, o Claude chama um e depois o outro. Na comparação de contatos, o Claude lê as pessoas no `superlogica-erp` e as envia ao `google-contatos` (`comparar_contatos_erp_google`), que lê a agenda e casa telefones e e-mails; nenhum conector chama o outro. As instruções de cada conector (`instructions` no `initialize`) orientam o modelo.

## Fase 1: local, stdio

```text
Claude Desktop ──stdio──> superlogica-erp ────HTTPS GET──> API Superlógica
```

- O Claude Desktop inicia cada servidor como processo filho e conversa por stdin/stdout.
- Os tokens ficam só no computador do usuário, nas variáveis de ambiente de cada processo.
- Toda resposta passa por `maskSensitive()` antes de ir ao Claude.

| Decisão | Por quê |
| :---- | :---- |
| `createMcpServer()` não conhece o transporte | O mesmo servidor serve stdio e HTTP |
| Nenhum estado, cache ou banco de dados | O servidor não guarda dados das fontes; reduz risco e escopo LGPD |
| Leitura só com GET em rotas fixas; escrita isolada em `escrita/` | Sem a variável de escrita, nenhum token consegue gravar por este código |
| Configuração só por variáveis de ambiente | Funciona igual no Claude Desktop, no systemd e no Docker |

## Fase 2 (em andamento): remoto em um servidor

Cada conector Node tem entrada HTTP nativa (`packages/core/src/http-server.ts`, ligada com `MCP_TRANSPORTE=http`): Streamable HTTP **sem estado**, com `createMcpHandler` do SDK criando um servidor MCP por requisição. Clientes, prévias e auditoria da escrita são criados uma vez por processo (`fabricaErp`, `fabricaGoogle`), para o `idPrevia` valer entre chamadas. Um container por conector, atrás de um proxy com HTTPS (veja [DOCKER.md](../DOCKER.md)). `GET /healthz` responde `ok` sem autenticação e é usado pelo `HEALTHCHECK` da imagem.

```text
claude.ai / Claude Desktop / celular
        │  HTTPS 443 (Bearer JWT)                provedor OAuth (login, consentimento, tokens)
        ▼                                                ▲ jwks
  Proxy reverso (TLS, domínio próprio)                   │
        │  http://<container>:8080/mcp                   │
        ▼                                                │
  superlogica-erp │ google-contatos │ scaza │ whatsapp ──┘
        │  HTTPS (GET; POST de leitura fixo na Scaza)
        ▼
  APIs
```

**OAuth 2.1** (`packages/core/src/oauth.ts`), conforme a especificação de autorização do MCP: o conector é *resource server*. Sem token, responde `401` com `resource_metadata`; publica os metadados RFC 9728 apontando para o provedor (`MCP_OAUTH_EMISSOR`); aceita só JWT assinado com chave assimétrica do provedor, com emissor, audiência (a URL pública), validade e escopos conferidos, e só para quem está em `MCP_OAUTH_USUARIOS`. Login, consentimento, registro de clientes e emissão ficam no provedor, então o conector continua sem estado. Sem `MCP_OAUTH_EMISSOR`, o servidor sobe sem autenticação e avisa no log (compatível com o segredo no caminho). Cada usuário (o `sub` do token) tem um limite de chamadas por minuto (`MCP_LIMITE_POR_MINUTO`, contadores em memória). O MCP do WhatsApp (`connectors/whatsapp/mcp/oauth.py`) aceita as mesmas variáveis de OAuth, com o `TokenVerifier` do SDK Python.

Próximos passos:

1. Revisar o tratamento de dados com o encarregado de LGPD antes de abrir para outros usuários.

## Fase 3 (em andamento): acesso de escrita

> **Google Contatos:** a escrita já existe no `google-contatos`, de forma opcional (`GOOGLE_CONTATOS_ESCRITA=true`), seguindo os itens 1 a 5 abaixo: ferramentas desligadas por padrão e token com escopo próprio, duas rotas fixas (criar e atualizar, sem exclusão), prévia com `idPrevia` assinado (`confirmar: true`), que expira, vale uma vez e deixa de valer se o contato mudar, `readOnlyHint: false`, esquemas zod com limites e auditoria de prévia, tentativa e resultado (stderr e arquivo opcional, sem valores). Detalhes em [`connectors/google-contatos/README.md`](../connectors/google-contatos/README.md).

No ERP (`superlogica-erp`), a escrita fica em `connectors/superlogica-erp/src/escrita/` e é **desligada por padrão**. Os cuidados planejados e como foram atendidos:

1. **Ligada só por variável explícita, com token próprio.** Sem `SUPERLOGICA_ESCRITA`, nenhuma ferramenta de escrita é registrada. Ela aceita `1` (todas as não financeiras) ou a lista das operações ligadas; as financeiras exigem também `SUPERLOGICA_ESCRITA_FINANCEIRA=1`. `SUPERLOGICA_ESCRITA_ACCESS_TOKEN` permite um usuário Superlógica dedicado, com permissão só nos módulos necessários; sem ele, o log de inicialização avisa que o token de leitura está sendo usado.
2. **Lista fixa de rotas de escrita.** `ROTAS_ESCRITA` (`escrita/cliente.ts`) declara cada par método e rota: as três operações com campos próprios e as 41 do catálogo (`escrita/catalogo.ts`), que cobrem todas as rotas `POST` e `PUT` da especificação, menos a importação de CSV. Não há `DELETE` nem rota genérica: cada operação é uma ferramenta com rota fixa. As que mexem com dinheiro ou desfazem lançamentos são marcadas como financeiras, exigem liberação própria e respeitam um teto de valor (`SUPERLOGICA_ESCRITA_VALOR_MAXIMO`). O cliente de leitura (`client.ts`) continua só com `get()`.
3. **Prévia e confirmação.** Toda ferramenta de escrita devolve primeiro uma prévia com o corpo exato e, nas atualizações, os valores atuais. Só grava com `confirmar: true` e o `idPrevia`, um HMAC do corpo com validade e uso único (`escrita/previa.ts`). Como o corpo é recalculado na confirmação, uma mudança nos argumentos ou no registro do ERP invalida a prévia. As ferramentas têm `readOnlyHint: false` e `destructiveHint`/`idempotentHint` conforme a operação, para o Claude pedir aprovação.
4. **Validação forte.** Esquemas zod com limites em cada campo, datas convertidas para MM/DD/AAAA por `toSuperlogicaDate()` e corpo em JSON, como na especificação.
5. **Log de auditoria.** `escrita/auditoria.ts` registra prévia, tentativa, sucesso, falha e recusa em stderr e, opcionalmente, num arquivo só de acréscimo (`SUPERLOGICA_AUDITORIA_ARQUIVO`). Textos livres viram tamanho e hash; documentos passam pela máscara. Se a tentativa não puder ser registrada, nada é enviado.
6. **Testes e homologação.** Os testes (`test/escrita.test.ts`) usam `fetch` simulado. Antes de ligar em produção, cada operação deve ser testada com um registro de homologação; 29 rotas, entre elas `POST /contratos/historico`, não têm o corpo documentado na especificação.
7. **LGPD.** Rever com o encarregado da imobiliária antes de liberar.

Próximas operações e as que ficam de fora estão no [ROADMAP](../ROADMAP.md).
