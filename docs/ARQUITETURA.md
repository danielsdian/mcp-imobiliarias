# Arquitetura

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
