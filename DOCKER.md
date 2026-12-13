# Rodar em Docker (servidor remoto)

Uma **imagem pronta** com os três servidores é publicada automaticamente no GitHub Container Registry, para `linux/amd64` e `linux/arm64`:

```text
ghcr.io/danielsdian/superlogica-imobiliarias-mcp:latest
```

No servidor não é preciso clonar o repositório nem fazer build: o `docker compose` só baixa a imagem. O [`Dockerfile`](Dockerfile) continua disponível para quem preferir compilar. A variável `MCP_ENTRY` escolhe qual deles o container expõe, e o [`supergateway`](https://github.com/supercorp-ai/supergateway) faz a ponte de stdio para **Streamable HTTP** na porta `8080`, sem mudar o código. Assim o Claude (web, desktop e celular) pode usar cada servidor como **conector personalizado**.

| Servidor | `MCP_ENTRY` |
| :---- | :---- |
| `superlogica-erp` | `dist/erp/index.js` (padrão) |
| `superlogica-crm` | `dist/crm/index.js` |
| `google-contatos` | `dist/google/index.js` |

- Endpoint MCP: `/mcp`; verificação de saúde: `/healthz`.
- O container roda com o usuário `node` (sem privilégios) e não grava nada em disco.
- Rode **um container por servidor**, cada um com só as próprias credenciais.

## Tags da imagem

Publicadas pelo workflow [`docker.yml`](.github/workflows/docker.yml):

| Tag | Quando muda | Uso |
| :---- | :---- | :---- |
| `latest` | A cada merge na `main` | Sempre a versão mais nova |
| `X.Y.Z` e `X.Y` (ex.: `0.3.0`, `0.3`) | A cada tag de versão `vX.Y.Z` | Produção estável: você escolhe quando atualizar |
| `sha-<commit>` | A cada merge na `main` | Fixar exatamente um commit, ou voltar atrás |

## Acesso à imagem (repositório privado)

Enquanto o repositório for **privado**, a imagem no GHCR também é privada, e o servidor precisa fazer login uma vez:

1. Em [github.com/settings/tokens](https://github.com/settings/tokens), crie um **token clássico** só com o escopo `read:packages` (tokens *fine-grained* ainda não servem para o GHCR). Dê um nome como "pull GHCR servidor" e uma validade.
2. No servidor:

   ```bash
   echo "<TOKEN>" | docker login ghcr.io -u <seu-usuario-github> --password-stdin
   ```

   O Docker guarda a credencial em `~/.docker/config.json` (do usuário que roda o `docker compose`). Esse token **só lê imagens**: não dá acesso ao código nem a outros recursos.

Se o repositório virar público, deixe o pacote público em **Packages > superlogica-imobiliarias-mcp > Package settings > Change visibility**, e o login deixa de ser necessário.

> **Atenção:** a porta 8080 não tem autenticação. **Nunca** a exponha direto na internet. Coloque os containers atrás de um proxy reverso com HTTPS e controle de acesso (veja [Segurança](#segurança)).

## Variáveis de ambiente

Um arquivo por servidor, com permissão `600` (modelo de todas as variáveis em [`.env.example`](.env.example)):

| Arquivo | Servidor | Variáveis |
| :---- | :---- | :---- |
| `env/erp.env` | `superlogica-erp` | `SUPERLOGICA_APP_TOKEN`, `SUPERLOGICA_ACCESS_TOKEN` |
| `env/crm.env` | `superlogica-crm` | `ARBO_IMOVEIS_TOKEN` e/ou `ARBO_LEADS_TOKEN` |
| `env/google.env` | `google-contatos` | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN` |

O `GOOGLE_REFRESH_TOKEN` é gerado **no seu computador** com `npm run google:auth` (precisa de navegador) e depois copiado para o servidor. Se você usa o [MCP oficial do Google](https://developers.google.com/people/v1/configure-mcp-server) para contatos, não suba o `google-contatos`.

## Exemplo com Docker Compose e Traefik

[Traefik](https://doc.traefik.io/traefik/) cuidando do HTTPS (Let's Encrypt), um domínio para os três servidores e um **segredo no caminho da URL** como controle de acesso mínimo. Troque `mcp.exemplo.com.br` pelo seu domínio e remova os serviços que não for usar.

```yaml
# compose.yaml
x-mcp: &mcp
  image: ghcr.io/danielsdian/superlogica-imobiliarias-mcp:latest   # ou uma versão fixa, ex.: :0.3
  restart: unless-stopped
  read_only: true
  tmpfs: [/tmp]
  networks: [proxy]

services:
  superlogica-erp:
    <<: *mcp
    env_file: env/erp.env
    environment: { MCP_ENTRY: dist/erp/index.js }
    labels:
      - traefik.enable=true
      - traefik.http.routers.mcp-erp.rule=Host(`mcp.exemplo.com.br`) && PathPrefix(`/${MCP_PATH_TOKEN}/erp`)
      - traefik.http.routers.mcp-erp.entrypoints=websecure
      - traefik.http.routers.mcp-erp.tls.certresolver=letsencrypt
      - traefik.http.routers.mcp-erp.middlewares=mcp-erp-strip
      - traefik.http.middlewares.mcp-erp-strip.stripprefix.prefixes=/${MCP_PATH_TOKEN}/erp
      - traefik.http.services.mcp-erp.loadbalancer.server.port=8080

  superlogica-crm:
    <<: *mcp
    env_file: env/crm.env
    environment: { MCP_ENTRY: dist/crm/index.js }
    labels:
      - traefik.enable=true
      - traefik.http.routers.mcp-crm.rule=Host(`mcp.exemplo.com.br`) && PathPrefix(`/${MCP_PATH_TOKEN}/crm`)
      - traefik.http.routers.mcp-crm.entrypoints=websecure
      - traefik.http.routers.mcp-crm.tls.certresolver=letsencrypt
      - traefik.http.routers.mcp-crm.middlewares=mcp-crm-strip
      - traefik.http.middlewares.mcp-crm-strip.stripprefix.prefixes=/${MCP_PATH_TOKEN}/crm
      - traefik.http.services.mcp-crm.loadbalancer.server.port=8080

  google-contatos:
    <<: *mcp
    env_file: env/google.env
    environment: { MCP_ENTRY: dist/google/index.js }
    labels:
      - traefik.enable=true
      - traefik.http.routers.mcp-google.rule=Host(`mcp.exemplo.com.br`) && PathPrefix(`/${MCP_PATH_TOKEN}/google`)
      - traefik.http.routers.mcp-google.entrypoints=websecure
      - traefik.http.routers.mcp-google.tls.certresolver=letsencrypt
      - traefik.http.routers.mcp-google.middlewares=mcp-google-strip
      - traefik.http.middlewares.mcp-google-strip.stripprefix.prefixes=/${MCP_PATH_TOKEN}/google
      - traefik.http.services.mcp-google.loadbalancer.server.port=8080

networks:
  proxy:
    external: true
```

Gere o segredo com `openssl rand -hex 32` e coloque `MCP_PATH_TOKEN=...` no `.env` da pasta do `compose.yaml` (o Compose usa esse arquivo para substituir `${MCP_PATH_TOKEN}` nos labels; ele **não** vai para dentro dos containers).

```bash
docker compose pull
docker compose up -d
docker compose logs -f    # cada servidor mostra "pronto (stdio, somente leitura)"
```

URLs dos conectores no Claude (**Configurações > Conectores > Adicionar conector personalizado**), um conector por servidor:

```text
https://mcp.exemplo.com.br/<MCP_PATH_TOKEN>/erp/mcp
https://mcp.exemplo.com.br/<MCP_PATH_TOKEN>/crm/mcp
https://mcp.exemplo.com.br/<MCP_PATH_TOKEN>/google/mcp
```

## Operação

- **Atualizar:** `docker compose pull && docker compose up -d` (com `:latest`; com versão fixa, troque a tag no `compose.yaml` antes).
- **Voltar uma versão:** troque a tag por uma versão anterior ou `sha-<commit>` e rode `docker compose up -d`.
- **Compilar localmente em vez de baixar:** troque `image:` por `build: <pasta-do-repositório>`.
- **Trocar tokens:** edite o `env/<servidor>.env` e rode `docker compose up -d <servidor>` (recria só aquele container).
- **Trocar o segredo da URL:** novo `MCP_PATH_TOKEN`, `docker compose up -d` e atualize os conectores no Claude.
- **Migrando da versão 0.2 (um container só):** o antigo `dist/index.js` não existe mais. Troque o serviço único pelos três acima e divida o `.env` em `env/erp.env`, `env/crm.env` e `env/google.env`. Sem `MCP_ENTRY`, a imagem sobe o servidor do ERP.

## Segurança

- **O segredo no caminho é uma proteção mínima:** quem tiver a URL acessa os dados. Não compartilhe a URL, troque o segredo periodicamente e desligue o log de acesso do proxy (a URL com o segredo apareceria nele).
- **Restrinja a origem** quando possível, por exemplo com uma allowlist de IPs no proxy liberando só os endereços de saída da Anthropic documentados para conectores.
- **O plano é OAuth 2.1** no próprio servidor, como prevê a especificação do MCP (veja [docs/ARQUITETURA.md](docs/ARQUITETURA.md#fase-2-em-andamento-remoto-em-um-servidor)).
- Revise o uso com o encarregado de LGPD antes de expor dados de clientes pela internet (veja [SECURITY.md](SECURITY.md#lgpd)).
