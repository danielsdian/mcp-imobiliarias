# Instalar o conector do Superlógica ERP

O conector lê contratos, imóveis, cobranças, repasses e o financeiro. A escrita vem desligada.

| Caminho | Quando usar |
| :---- | :---- |
| [A. No seu computador](#a-no-seu-computador) | Só o Claude Desktop, sem servidor |
| [B. Em um servidor](#b-em-um-servidor-docker) | Claude na web e no celular |

Faça primeiro a parte das credenciais: ela vale para os dois caminhos.

## Credenciais

| Variável | O que é |
| :---- | :---- |
| `SUPERLOGICA_APP_TOKEN` | Token da aplicação |
| `SUPERLOGICA_ACCESS_TOKEN` | Token de acesso do usuário |

Gere os dois no Superlógica com um **usuário dedicado, só de consulta**: o token herda as permissões de quem o gerou. A Superlógica cobra por integrações via API desde 01/07/2026; confirme com o suporte se a sua entra nessa cobrança.

## A. No seu computador

1. Baixe `superlogica-erp-<versão>.mcpb` da última release.
2. Dê dois cliques no arquivo e preencha o App token e o Access token. Deixe **Escrita** vazio. Os segredos ficam no cofre do sistema.
3. Teste no Claude Desktop: "quais contratos têm reajuste em janeiro?".

## B. Em um servidor (Docker)

Precisa de Docker com Compose, um Traefik já funcionando na rede `proxy` e um domínio apontando para o servidor.

### 1. Arquivos de ambiente

Use uma pasta só deste conector: o comando abaixo grava um `.env` e apagaria o que já existisse nela.

```bash
mkdir -p mcp-erp && cd mcp-erp
umask 077
mkdir -p env
cat > .env <<FIM
MCP_DOMINIO=mcp.exemplo.com.br
MCP_VERSAO=0.17.0
MCP_PATH_TOKEN=$(openssl rand -hex 32)
FIM
```

Troque o domínio e confira em Releases qual é a versão mais recente. Depois crie `env/erp.env` com:

```bash
SUPERLOGICA_APP_TOKEN=...
SUPERLOGICA_ACCESS_TOKEN=...
```

### 2. Arquivo `compose.yaml`

```yaml
services:
  superlogica-erp:
    image: ghcr.io/danielsdian/mcp-superlogica-imobiliarias/superlogica-erp:${MCP_VERSAO:?defina no .env}
    restart: unless-stopped
    read_only: true
    tmpfs: [/tmp]
    networks: [proxy]
    env_file: env/erp.env
    labels:
      - traefik.enable=true
      - traefik.http.routers.mcp-erp.rule=Host(`${MCP_DOMINIO:?defina no .env}`) && PathPrefix(`/${MCP_PATH_TOKEN:?defina no .env}/erp`)
      - traefik.http.routers.mcp-erp.entrypoints=websecure
      - traefik.http.routers.mcp-erp.tls.certresolver=letsencrypt
      - traefik.http.routers.mcp-erp.middlewares=mcp-erp-strip
      - traefik.http.middlewares.mcp-erp-strip.stripprefix.prefixes=/${MCP_PATH_TOKEN}/erp
      - traefik.http.services.mcp-erp.loadbalancer.server.port=8080

networks:
  proxy:
    external: true
```

Ajuste `entrypoints` e `certresolver` aos nomes do seu Traefik.

### 3. Suba e confira

```bash
docker compose up -d
docker compose ps
```

Depois de cerca de um minuto, o contêiner deve estar `healthy`. Teste a URL pública sem mostrar o segredo:

```bash
set -a; . ./.env; set +a
curl -s -o /dev/null -w '%{http_code}\n' -X POST "https://$MCP_DOMINIO/$MCP_PATH_TOKEN/erp/mcp" \
  -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"teste","version":"1"}}}'
```

`200` é funcionando. `404` é rota, token ou domínio errado. Para ver a rota sem expor o segredo (`${...}` escrito por extenso é variável que não foi substituída):

```bash
docker inspect -f '{{index .Config.Labels "traefik.http.routers.mcp-erp.rule"}}' \
  "$(docker compose ps -q superlogica-erp)" | sed -E 's/[A-Fa-f0-9]{32,}/***/g'
```

### 4. Adicione no Claude

**Configurações > Conectores > Adicionar conector personalizado**, com a URL `https://SEU_DOMINIO/SEU_TOKEN/erp/mcp`. A URL é uma senha: não cole em chat, issue nem captura de tela.

Para login em vez de segredo na URL, veja OAuth 2.1 no [DOCKER.md](../DOCKER.md).

## Se algo der errado

| Sintoma | Causa provável |
| :---- | :---- |
| "faltam as variáveis" | Algum dos dois tokens não foi preenchido |
| `HTTP 401` ou `403` | Token inválido, expirado ou sem permissão |

Para ligar a escrita, siga o [README do conector](../connectors/superlogica-erp/README.md).
