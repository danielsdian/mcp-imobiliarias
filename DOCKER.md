# Rodar em Docker (servidor remoto)

O conector tem uma **imagem pronta**, publicada automaticamente no GitHub Container Registry para `linux/amd64` e `linux/arm64`:

| Conector | Imagem |
| :---- | :---- |
| `superlogica-erp` | `ghcr.io/danielsdian/mcp-superlogica-imobiliarias/superlogica-erp:latest` |

> **Outros conectores:** desde dezembro de 2026, as imagens novas do WhatsApp, do Google Contatos e da Scaza saem pelos repositórios de cada um ([ADR 0006](docs/adr/0006-cisao-do-monorepo.md)): `ghcr.io/danielsdian/mcp-whatsapp/{bridge,mcp,whisper}`, `ghcr.io/danielsdian/mcp-google-contatos` e `ghcr.io/danielsdian/mcp-scaza`, com o `DOCKER.md` de cada repositório. As tags antigas desses conectores continuam publicadas nos caminhos deste repositório, sem atualizações.
>
> **Caminho antigo das imagens:** o repositório se chamava `mcp-imobiliarias`, e o workflow publica em `ghcr.io/<dono>/<repositório>/<conector>`. Desde a troca de nome, em dezembro de 2026, `nightly` e as releases novas saem em `ghcr.io/danielsdian/mcp-superlogica-imobiliarias/`. As tags até `superlogica-erp` 0.13.0, `google-contatos` 2.3.2, `whatsapp` 0.7.5 e `scaza` 1.0.2 continuam em `ghcr.io/danielsdian/mcp-imobiliarias/<conector>`, mas esse caminho não recebe mais atualizações: troque o `image:` do `compose.yaml` para o caminho novo.

No servidor não é preciso clonar o repositório nem fazer build: o `docker compose` só baixa as imagens. Para compilar uma imagem localmente, use o [`docker/node.Dockerfile`](docker/node.Dockerfile) com `--build-arg CONNECTOR=superlogica-erp`. A imagem liga a entrada HTTP nativa do núcleo (`MCP_TRANSPORTE=http`): **Streamable HTTP** sem estado na porta `8080`, com [OAuth 2.1](#oauth-21-recomendado) opcional. Assim o Claude (web, desktop e celular) pode usar o conector como **conector personalizado**.

- Endpoint MCP: `/mcp`; verificação de saúde: `/healthz` (usada pelo `HEALTHCHECK` da imagem; veja [Operação](#operação)).
- O container roda com o usuário `node` (sem privilégios) e não grava nada em disco.
- O container recebe só as credenciais do ERP; os conectores irmãos rodam em containers próprios.

## Tags da imagem

Publicadas pelo workflow [`docker.yml`](.github/workflows/docker.yml):

| Tag | Quando muda | Uso |
| :---- | :---- | :---- |
| `X.Y.Z` (ex.: `0.17.0`) | Nunca: aponta sempre para a mesma release | **Recomendado no servidor:** você escolhe quando atualizar |
| `X.Y` e `X` (ex.: `0.17`, `0`) | A cada release compatível daquela linha | Recebe correções sem trocar a tag |
| `latest` | A cada release do conector | Sempre a última release estável |
| `nightly` | A cada merge na `main` | Testar o que ainda não foi lançado |
| `sha-<commit>` | A cada merge na `main` | Fixar exatamente um commit, ou voltar atrás |

O conector tem versão e changelog próprios ([`CHANGELOG.md`](connectors/superlogica-erp/CHANGELOG.md)), e as releases aparecem na página **Releases** do GitHub com tags como `superlogica-erp-v0.17.0`.

### Fixar uma versão

No `compose.yaml`, troque `latest` pela versão da release que você quer rodar (a página **Releases** mostra a última):

```yaml
services:
  superlogica-erp:
    image: ghcr.io/danielsdian/mcp-superlogica-imobiliarias/superlogica-erp:<versão>
```

Para atualizar, leia o CHANGELOG do conector, troque a versão e rode `docker compose pull && docker compose up -d`. Para voltar atrás, ponha a versão anterior de novo.

## Acesso às imagens

O repositório é público, mas o GHCR cria cada pacote como **privado** na primeira publicação. Para dispensar login no servidor, deixe o pacote público uma vez em **Packages > mcp-superlogica-imobiliarias/<conector> > Package settings > Change visibility** (os pacotes do caminho antigo, `mcp-imobiliarias/<conector>`, têm a visibilidade própria).

Se preferir manter o pacote privado, o servidor precisa fazer login uma vez:

1. Em [github.com/settings/tokens](https://github.com/settings/tokens), crie um **token clássico** só com o escopo `read:packages` (tokens *fine-grained* ainda não servem para o GHCR). Dê um nome como "pull GHCR servidor" e uma validade.
2. No servidor:

   ```bash
   echo "<TOKEN>" | docker login ghcr.io -u <seu-usuario-github> --password-stdin
   ```

   O Docker guarda a credencial em `~/.docker/config.json` (do usuário que roda o `docker compose`). Esse token **só lê imagens**: não dá acesso ao código nem a outros recursos.

> **Atenção:** sem `MCP_OAUTH_EMISSOR`, a porta 8080 não tem autenticação (o log de inicialização avisa). **Nunca** a exponha direto na internet: use um proxy reverso com HTTPS e [OAuth](#oauth-21-recomendado) ou, no mínimo, um segredo no caminho (veja [Segurança](#segurança)).

## Variáveis de ambiente

Um arquivo, com permissão `600` (modelo de todas as variáveis em [`.env.example`](.env.example)):

| Arquivo | Servidor | Variáveis |
| :---- | :---- | :---- |
| `env/erp.env` | `superlogica-erp` | `SUPERLOGICA_APP_TOKEN`, `SUPERLOGICA_ACCESS_TOKEN` (opcional: `SUPERLOGICA_FINANCEIRO_BASE_URL`; e, só se for ligar a escrita, `SUPERLOGICA_ESCRITA`, `SUPERLOGICA_ESCRITA_FINANCEIRA`, `SUPERLOGICA_ESCRITA_VALOR_MAXIMO`, `SUPERLOGICA_ESCRITA_ACCESS_TOKEN`, `SUPERLOGICA_ESCRITA_APP_TOKEN`, `SUPERLOGICA_ESCRITA_SEGREDO`, `SUPERLOGICA_ESCRITA_VALIDADE_MIN`, `SUPERLOGICA_AUDITORIA_ARQUIVO` e `SUPERLOGICA_ESCRITA_OPERADOR`) |

**Escrita no ERP:** desligada por padrão. Para ligar, siga o [README do conector](connectors/superlogica-erp/README.md#-escrita-opcional-desligada-por-padrão). Para guardar a auditoria, monte um volume gravável pelo usuário do container (ex.: `./auditoria:/auditoria`) e use `SUPERLOGICA_AUDITORIA_ARQUIVO=/auditoria/erp-escrita.jsonl`. O log de inicialização diz se a escrita está ligada e quais operações.

O conector também aceita `MCP_HTTP_PORTA` (padrão `8080`), `MCP_LIMITE_POR_MINUTO` (chamadas por minuto por usuário, padrão `120`; `0` desliga; acima dele a resposta é `429`) e as variáveis `MCP_OAUTH_*` e `MCP_URL_PUBLICA` de [OAuth](#oauth-21-recomendado), no mesmo `env/erp.env`.

Para o Claude mostrar outro nome ao adicionar o conector (útil com duas instâncias da mesma imagem), defina `MCP_NOME`. O padrão é `Superlogica ERP`.

## Exemplo com Docker Compose e Traefik

[Traefik](https://doc.traefik.io/traefik/) cuidando do HTTPS (Let's Encrypt), um domínio e um **segredo no caminho da URL** como controle de acesso mínimo. Troque `mcp.exemplo.com.br` pelo seu domínio. Os conectores irmãos podem entrar no mesmo `compose.yaml`, com os exemplos dos repositórios deles.

```yaml
# compose.yaml
x-mcp: &mcp
  restart: unless-stopped
  read_only: true
  tmpfs: [/tmp]
  networks: [proxy]

services:
  superlogica-erp:
    <<: *mcp
    image: ghcr.io/danielsdian/mcp-superlogica-imobiliarias/superlogica-erp:<versão>   # versão fixa; veja "Fixar uma versão"
    env_file: env/erp.env
    labels:
      - traefik.enable=true
      - traefik.http.routers.mcp-erp.rule=Host(`mcp.exemplo.com.br`) && PathPrefix(`/${MCP_PATH_TOKEN}/erp`)
      - traefik.http.routers.mcp-erp.entrypoints=websecure
      - traefik.http.routers.mcp-erp.tls.certresolver=letsencrypt
      - traefik.http.routers.mcp-erp.middlewares=mcp-erp-strip
      - traefik.http.middlewares.mcp-erp-strip.stripprefix.prefixes=/${MCP_PATH_TOKEN}/erp
      - traefik.http.services.mcp-erp.loadbalancer.server.port=8080

networks:
  proxy:
    external: true
```

Gere o segredo com `openssl rand -hex 32` e coloque `MCP_PATH_TOKEN=...` no `.env` da pasta do `compose.yaml` (o Compose usa esse arquivo para substituir `${MCP_PATH_TOKEN}` nos labels; ele **não** vai para dentro dos containers).

```bash
docker compose pull
docker compose up -d
docker compose logs -f    # o servidor mostra "pronto (http, porta 8080)", se a escrita está ligada e se há OAuth
```

URL do conector no Claude (**Configurações > Conectores > Adicionar conector personalizado**):

```text
https://mcp.exemplo.com.br/<MCP_PATH_TOKEN>/erp/mcp
```

## OAuth 2.1 (recomendado)

Com OAuth, o Claude pede login na primeira vez que você adiciona o conector, e só entra quem está na lista. O conector é só *resource server*: confere o token (JWT) emitido por um provedor OAuth externo e não guarda nada. O provedor faz login e consentimento, e precisa ter:

- **Registro dinâmico de cliente** (DCR) ou CIMD, para o Claude se registrar sozinho; ou um cliente criado à mão, com o *Client ID* informado em **Configurações avançadas** ao adicionar o conector.
- Redirect `https://claude.ai/api/mcp/auth_callback` (e `http://localhost/callback` em qualquer porta, para o Claude Code).
- PKCE S256 e access token em **JWT assinado** (RS256, ES256 ou EdDSA) com `aud` igual à URL do conector. Auth0 (com uma *API* cujo identificador é a URL do conector), Keycloak e Authentik servem.

No `env/erp.env`:

```bash
MCP_URL_PUBLICA=https://mcp.exemplo.com.br/erp/mcp     # exatamente a URL que vai no Claude
MCP_OAUTH_EMISSOR=https://login.exemplo.com.br/        # issuer, igual ao claim iss (com ou sem barra, como o provedor emite)
MCP_OAUTH_USUARIOS=voce@exemplo.com.br                 # e-mail ou sub permitidos, separados por vírgula
# MCP_OAUTH_AUDIENCIA=                                 # se o provedor usar outro aud (padrão: MCP_URL_PUBLICA)
# MCP_OAUTH_JWKS_URL=                                  # padrão: descoberto em <emissor>/.well-known/openid-configuration
# MCP_OAUTH_ESCOPOS=                                   # escopos exigidos em todo token
```

Sem token, o conector responde `401` apontando para `/.well-known/oauth-protected-resource/erp/mcp`, que diz ao Claude qual provedor usar. Com OAuth não há segredo no caminho; o Traefik encaminha a rota do conector e a dos metadados:

```yaml
    labels:
      - traefik.enable=true
      - traefik.http.routers.mcp-erp.rule=Host(`mcp.exemplo.com.br`) && (PathPrefix(`/erp`) || PathPrefix(`/.well-known/oauth-protected-resource/erp`))
      - traefik.http.routers.mcp-erp.entrypoints=websecure
      - traefik.http.routers.mcp-erp.tls.certresolver=letsencrypt
      - traefik.http.routers.mcp-erp.middlewares=mcp-erp-strip
      - traefik.http.middlewares.mcp-erp-strip.stripprefix.prefixes=/erp
      - traefik.http.services.mcp-erp.loadbalancer.server.port=8080
```

Um usuário fora de `MCP_OAUTH_USUARIOS` recebe `403`; token vencido, de outro emissor ou para outra URL recebe `401`; quem passa de `MCP_LIMITE_POR_MINUTO` recebe `429` com `Retry-After`. O log mostra só método, rota, status e duração.

## Operação

- **Atualizar:** troque a versão no `compose.yaml` (ou use `latest`, que acompanha a última release) e rode `docker compose pull && docker compose up -d`.
- **Voltar uma versão:** troque a tag por uma versão anterior ou `sha-<commit>` e rode `docker compose up -d`.
- **Compilar localmente em vez de baixar:** troque `image:` por `build: { context: <pasta-do-repositório>, dockerfile: docker/node.Dockerfile, args: { CONNECTOR: <conector> } }`.
- **Atualizar patches do sistema operacional nas imagens (manutenção):** a imagem base em `docker/node.Dockerfile` (`node:26-alpine`) fica fixada por digest `@sha256`. Quando sair correção de segurança no Alpine (`busybox`/`ssl_client`) sem digest novo, bumpe `ALPINE_UPGRADE_REV` para invalidar o cache do BuildKit e confira as versões impressas no log do build. Em caso de atraso de espelho entre arquiteturas (como `aarch64` no Alpine 3.25 em `2026-12-18`), o scan `amd64` pode fechar antes do `arm64`.
- **Verificação de saúde:** a imagem traz `HEALTHCHECK`, e `docker compose ps` mostra `healthy` ou `unhealthy` sem configuração no compose. O conector responde `ok` em `GET /healthz` (fora do segredo e do OAuth). O Traefik deixa de rotear para um contêiner `unhealthy`. O Docker não reinicia contêiner `unhealthy` sozinho.
- **Trocar tokens:** edite o `env/erp.env` e rode `docker compose up -d superlogica-erp` (recria só aquele container).
- **Trocar o segredo da URL:** novo `MCP_PATH_TOKEN`, `docker compose up -d` e atualize o conector no Claude.
- **Passar a usar OAuth:** configure o provedor, preencha as variáveis de [OAuth](#oauth-21-recomendado), troque os labels do Traefik e adicione o conector de novo no Claude com a URL sem o segredo.
- **Migrando da imagem única (`superlogica-imobiliarias-mcp`, até 0.3):** troque `image:` pela imagem do conector e remova `MCP_ENTRY` (a imagem já sabe o que expor). Os arquivos `env/*.env` continuam iguais. O serviço `superlogica-crm` deixou de existir: remova-o.

## Segurança

- **Verifique a proveniência das imagens** antes de subir em produção: confira o atestado Sigstore com `gh attestation verify oci://ghcr.io/danielsdian/mcp-superlogica-imobiliarias/superlogica-erp:<versão> --repo danielsdian/mcp-superlogica-imobiliarias --signer-workflow danielsdian/mcp-superlogica-imobiliarias/.github/workflows/docker.yml` ([passo a passo no README](README.md#verify-releases)).
- **Prefira OAuth** ([acima](#oauth-21-recomendado)): o acesso passa a depender de login e da lista de usuários, e a URL deixa de ser segredo.
- **Sem OAuth, a URL do conector é uma credencial.** Com o segredo no caminho, quem tiver a URL acessa os dados. Ela fica **só** nas configurações de conectores do Claude e no `.env` do servidor: nunca no repositório, em issues, em capturas de tela, em documentos ou em projetos compartilhados. Troque o segredo periodicamente e desligue o log de acesso do proxy (a URL com o segredo apareceria nele).
- **Restrinja a origem** quando possível, por exemplo com uma allowlist de IPs no proxy liberando só os endereços de saída da Anthropic documentados para conectores.
- Revise o uso com o encarregado de LGPD antes de expor dados de clientes pela internet (veja [SECURITY.md](SECURITY.md#lgpd)).
