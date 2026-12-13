# Arquitetura

## Fontes de dados

| Fonte | Cliente | Autenticação | Rotas |
|---|---|---|---|
| ERP Superlógica | `src/client.ts` | headers `app_token` + `access_token` | lista fixa `READ_ONLY_PATHS` |
| CRM Arbo, imóveis | `src/arbo.ts` (`ArboImoveisClient`) | header `Authorization: <token>` | métodos fixos por rota |
| CRM Arbo, leads | `src/arbo.ts` (`ArboLeadsClient`) | header `Authorization: <token>` (token próprio) | `/leads`, `/leads/:id` |
| Google Contatos | `src/google.ts` | OAuth 2.0, refresh token, escopo `contacts.readonly` | People API |

Todas usam o mesmo `getJson()` de `src/http.ts`, que só faz `GET`. Identificadores que entram no caminho da URL são validados
(`[A-Za-z0-9_-]`) para impedir que um argumento mude a rota chamada. Cada fonte só é ligada quando todas as variáveis dela existem.

## Fase 1 (este repositório): local, stdio

```
Claude Desktop ──stdio──> superlogica-imobiliarias-mcp ──HTTPS GET──> apps.superlogica.net/imobiliaria/api
   (seu PC)                 (processo no seu PC)
```

- O Claude Desktop inicia o servidor como processo filho e conversa por stdin/stdout.
- Os tokens ficam só no seu computador, nas variáveis de ambiente do processo.
- Toda resposta passa por `maskSensitive()` antes de ir ao Claude.

### Decisões que preparam a fase 2

| Decisão | Por quê |
|---|---|
| `createServer()` em `server.ts` não conhece o transporte | O mesmo servidor será conectado a um transporte HTTP na fase 2 |
| Nenhum estado, cache ou banco de dados | A VPS não guardará dados do ERP; reduz risco e escopo LGPD |
| Cliente só com `get()` e lista fechada de rotas | Mesmo que um token tenha permissão de escrita, este servidor não escreve |
| Configuração só por variáveis de ambiente | Funciona igual em Claude Desktop, systemd e Docker |

## Fase 2 (planejada): remoto em um servidor

```
claude.ai / Claude Desktop / celular
        │  HTTPS 443 + OAuth 2.1
        ▼
  Caddy ou Nginx (TLS, domínio próprio)
        │  http://127.0.0.1:3000/mcp
        ▼
  superlogica-imobiliarias-mcp (Streamable HTTP, sem estado)
        │  HTTPS GET + app_token/access_token
        ▼
  API Superlógica
```

Itens a implementar:

1. `src/http.ts`: entrypoint com `StreamableHTTPServerTransport` do SDK, modo sem estado (um servidor por requisição), ouvindo apenas em `127.0.0.1`.
2. **OAuth 2.1** conforme a especificação de autorização do MCP: o servidor atua como *resource server*, validando tokens emitidos por um provedor (ex.: Auth0, Keycloak, Cloudflare Access ou o próprio Google), com allowlist de usuários. O Claude faz o fluxo de login como conector personalizado.
3. **TLS** com Let's Encrypt via Caddy, domínio próprio apontando para a VPS; portas 80/443 liberadas no firewall do provedor e no do sistema.
4. Tokens da Superlógica em arquivo de ambiente do systemd com permissão `600` (ou Docker secrets), nunca no repositório.
5. Logs sem conteúdo de respostas (só ferramenta, duração e status), rate limiting por usuário.
6. Revisar o tratamento de dados com o encarregado de LGPD da imobiliária antes de abrir para outros usuários.

## Fase 3 (planejada): acesso de escrita

O plano é, num futuro próximo, permitir que o Claude também **grave** no ERP (por exemplo, registrar uma manutenção ou atualizar um cadastro). Hoje nada disso existe: o cliente HTTP só tem `get()`. A escrita só entra com estes cuidados:

1. **Servidor e token separados.** A escrita roda numa instância própria (ou ferramentas habilitadas por variável explícita, desligadas por padrão), com um usuário Superlógica dedicado, com permissão de escrita só nos módulos necessários. O token só de leitura continua sendo o padrão.
2. **Lista fixa de rotas de escrita.** Cada operação permitida (`POST`/`PUT`) é declarada uma a uma, como hoje com o `GET`. Nada de rota genérica, e operações destrutivas (excluir, estornar, liquidar, invalidar) ficam de fora até decisão explícita.
3. **Confirmação antes de gravar.** Toda ferramenta de escrita mostra primeiro o que vai mudar (valores atuais e novos) e só grava com confirmação do usuário. As ferramentas são marcadas com `destructiveHint`/`readOnlyHint: false` para o Claude pedir aprovação.
4. **Validação forte.** Esquemas zod estritos para cada campo, datas no formato MM/DD/AAAA exigido pela API e limites de valor.
5. **Log de auditoria.** Cada gravação registra quem pediu, quando, a rota, os campos alterados e a resposta da API, sem dados pessoais em texto aberto, em armazenamento só de acréscimo.
6. **Testes e homologação.** Primeiro contra o ambiente de teste da Superlógica, depois em produção com um conjunto pequeno de operações.
7. **LGPD.** Rever com o encarregado da imobiliária antes de liberar.

