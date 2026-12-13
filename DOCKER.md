# Rodar o MCP da Superlógica em Docker na VPS

O `Dockerfile` deste repositório compila o MCP (stdio) e o expõe em Streamable HTTP na
porta 8080 com o `supergateway`, sem mudar o código do servidor.

Na VPS, o serviço faz parte da stack em `/srv/stack` (app `apps/superlogica-mcp`), publicado
pelo Traefik com HTTPS, segredo no caminho da URL, IPs da Anthropic e log de acesso desligado.

## Ligar (com os tokens reais)

```bash
git clone <este repo> /srv/superlogica-imobiliarias-mcp
nano /srv/mcp/.env     # tokens do usuário SOMENTE LEITURA
cd /srv/stack && docker compose --profile superlogica-mcp up -d --build
docker compose --profile superlogica-mcp logs -f
```

Para subir junto com o resto, adicione `superlogica-mcp` em `COMPOSE_PROFILES` no `/srv/stack/.env`.

URL do conector no Claude (Configurações > Conectores > Adicionar conector personalizado):
`https://mcp.exemplo.com.br/<SUPERLOGICA_MCP_PATH_TOKEN>/mcp`
(o segredo está em `/srv/stack/.env`).

## Operação

- Atualizar: `git -C /srv/superlogica-imobiliarias-mcp pull && docker compose --profile superlogica-mcp up -d --build`
- Trocar o segredo: novo valor em `SUPERLOGICA_MCP_PATH_TOKEN` (`openssl rand -hex 32`), `up -d`, e atualizar o conector.
