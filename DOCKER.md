# Rodar em Docker (servidor remoto)

Cada conector tem uma **imagem pronta**, publicada automaticamente no GitHub Container Registry para `linux/amd64` e `linux/arm64`:

| Conector | Imagem |
| :---- | :---- |
| `superlogica-erp` | `ghcr.io/danielsdian/mcp-superlogica-imobiliarias/superlogica-erp:latest` |
| `google-contatos` | `ghcr.io/danielsdian/mcp-superlogica-imobiliarias/google-contatos:latest` |
| `whatsapp` (ponte) | `ghcr.io/danielsdian/mcp-superlogica-imobiliarias/whatsapp-bridge:latest` |
| `whatsapp` (MCP) | `ghcr.io/danielsdian/mcp-superlogica-imobiliarias/whatsapp-mcp:latest` |
| `scaza` | `ghcr.io/danielsdian/mcp-superlogica-imobiliarias/scaza:latest` |
| `whisper` (transcrição opcional do WhatsApp) | `ghcr.io/danielsdian/mcp-superlogica-imobiliarias/whisper:<versão>` ([veja abaixo](#whatsapp)) |

> **Caminho antigo das imagens:** o repositório se chamava `mcp-imobiliarias`, e o workflow publica em `ghcr.io/<dono>/<repositório>/<conector>`. Desde a troca de nome, em dezembro de 2026, `nightly` e as releases novas saem em `ghcr.io/danielsdian/mcp-superlogica-imobiliarias/`. As tags até `superlogica-erp` 0.13.0, `google-contatos` 2.3.2, `whatsapp` 0.7.5 e `scaza` 1.0.2 continuam em `ghcr.io/danielsdian/mcp-imobiliarias/<conector>`, mas esse caminho não recebe mais atualizações: troque o `image:` do `compose.yaml` para o caminho novo.

No servidor não é preciso clonar o repositório nem fazer build: o `docker compose` só baixa as imagens. Para compilar uma imagem localmente, use o [`docker/node.Dockerfile`](docker/node.Dockerfile) com `--build-arg CONNECTOR=<conector>`. A imagem liga a entrada HTTP nativa do núcleo (`MCP_TRANSPORTE=http`): **Streamable HTTP** sem estado na porta `8080`, com [OAuth 2.1](#oauth-21-recomendado) opcional. Assim o Claude (web, desktop e celular) pode usar cada conector como **conector personalizado**.

- Endpoint MCP: `/mcp`; verificação de saúde: `/healthz` (usada pelo `HEALTHCHECK` da imagem; veja [Operação](#operação)).
- O container roda com o usuário `node` (sem privilégios) e não grava nada em disco.
- O WhatsApp é diferente: é um MCP em Python, aceita [OAuth 2.1](#oauth-21-recomendado) ou segredo no próprio caminho (`/<WA_MCP_TOKEN>/mcp`), e a ponte guarda a sessão e as mensagens num volume. Veja [WhatsApp](#whatsapp).
- Rode **um container por conector**, cada um com só as próprias credenciais.

## Tags da imagem

Publicadas pelo workflow [`docker.yml`](.github/workflows/docker.yml):

| Tag | Quando muda | Uso |
| :---- | :---- | :---- |
| `X.Y.Z` (ex.: `0.13.0`) | Nunca: aponta sempre para a mesma release | **Recomendado no servidor:** você escolhe quando atualizar |
| `X.Y` e `X` (ex.: `0.13`, `0`) | A cada release compatível daquela linha | Recebe correções sem trocar a tag |
| `latest` | A cada release do conector | Sempre a última release estável |
| `nightly` | A cada merge na `main` | Testar o que ainda não foi lançado |
| `sha-<commit>` | A cada merge na `main` | Fixar exatamente um commit, ou voltar atrás |

Cada conector tem a própria versão e o próprio changelog ([`superlogica-erp`](connectors/superlogica-erp/CHANGELOG.md), [`google-contatos`](connectors/google-contatos/CHANGELOG.md), [`whatsapp`](connectors/whatsapp/CHANGELOG.md) e [`scaza`](connectors/scaza/CHANGELOG.md)), e as releases aparecem na página **Releases** do GitHub com tags como `superlogica-erp-v0.13.0`, `google-contatos-v2.3.2`, `whatsapp-v0.7.5` e `scaza-v1.0.2`. As duas imagens do WhatsApp (`whatsapp-bridge` e `whatsapp-mcp`) sempre saem juntas, com a mesma versão.

### Fixar uma versão

No `compose.yaml`, troque `latest` pela versão da release que você quer rodar (a página **Releases** mostra a última de cada conector):

```yaml
services:
  superlogica-erp:
    image: ghcr.io/danielsdian/mcp-superlogica-imobiliarias/superlogica-erp:<versão>
  google-contatos:
    image: ghcr.io/danielsdian/mcp-superlogica-imobiliarias/google-contatos:<versão>
  whatsapp-bridge:
    image: ghcr.io/danielsdian/mcp-superlogica-imobiliarias/whatsapp-bridge:<versão>
  whatsapp-mcp:
    image: ghcr.io/danielsdian/mcp-superlogica-imobiliarias/whatsapp-mcp:<versão>
  scaza:
    image: ghcr.io/danielsdian/mcp-superlogica-imobiliarias/scaza:<versão>
```

Para atualizar, leia o CHANGELOG do conector, troque a versão e rode `docker compose pull && docker compose up -d`. Para voltar atrás, ponha a versão anterior de novo.

## Acesso às imagens

O repositório é público, mas o GHCR cria cada pacote como **privado** na primeira publicação. Para dispensar login no servidor, deixe cada pacote público uma vez em **Packages > mcp-superlogica-imobiliarias/<conector> > Package settings > Change visibility** (os pacotes do caminho antigo, `mcp-imobiliarias/<conector>`, têm a visibilidade própria).

Se preferir manter os pacotes privados, o servidor precisa fazer login uma vez:

1. Em [github.com/settings/tokens](https://github.com/settings/tokens), crie um **token clássico** só com o escopo `read:packages` (tokens *fine-grained* ainda não servem para o GHCR). Dê um nome como "pull GHCR servidor" e uma validade.
2. No servidor:

   ```bash
   echo "<TOKEN>" | docker login ghcr.io -u <seu-usuario-github> --password-stdin
   ```

   O Docker guarda a credencial em `~/.docker/config.json` (do usuário que roda o `docker compose`). Esse token **só lê imagens**: não dá acesso ao código nem a outros recursos.

> **Atenção:** sem `MCP_OAUTH_EMISSOR`, a porta 8080 não tem autenticação (o log de inicialização avisa). **Nunca** a exponha direto na internet: use um proxy reverso com HTTPS e [OAuth](#oauth-21-recomendado) ou, no mínimo, um segredo no caminho (veja [Segurança](#segurança)).

## Variáveis de ambiente

Um arquivo por servidor, com permissão `600` (modelo de todas as variáveis em [`.env.example`](.env.example)):

| Arquivo | Servidor | Variáveis |
| :---- | :---- | :---- |
| `env/erp.env` | `superlogica-erp` | `SUPERLOGICA_APP_TOKEN`, `SUPERLOGICA_ACCESS_TOKEN` (opcional: `SUPERLOGICA_FINANCEIRO_BASE_URL`; e, só se for ligar a escrita, `SUPERLOGICA_ESCRITA`, `SUPERLOGICA_ESCRITA_FINANCEIRA`, `SUPERLOGICA_ESCRITA_VALOR_MAXIMO`, `SUPERLOGICA_ESCRITA_ACCESS_TOKEN`, `SUPERLOGICA_ESCRITA_SEGREDO`, `SUPERLOGICA_AUDITORIA_ARQUIVO` e `SUPERLOGICA_ESCRITA_OPERADOR`) |
| `env/google.env` | `google-contatos` | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`; opcionais `GOOGLE_CONTATOS_DESCRICAO`, `GOOGLE_CONTATOS_ESCRITA` e `GOOGLE_CONTATOS_AUDITORIA_ARQUIVO` |
| `env/scaza.env` | `scaza` | `SCAZA_USUARIO`, `SCAZA_SENHA`; opcional `SCAZA_URL` (homologação) |

**Escrita no ERP:** desligada por padrão. Para ligar, siga o [README do conector](connectors/superlogica-erp/README.md#-escrita-opcional-desligada-por-padrão). Para guardar a auditoria, monte um volume gravável pelo usuário do container (ex.: `./auditoria:/auditoria`) e use `SUPERLOGICA_AUDITORIA_ARQUIVO=/auditoria/erp-escrita.jsonl`. O log de inicialização diz se a escrita está ligada e quais operações.

**Escrita no Google Contatos:** desligada por padrão. Exige refresh token com o escopo `https://www.googleapis.com/auth/contacts` (`npm run google:auth -- --escrita`) e `GOOGLE_CONTATOS_ESCRITA=true` em `env/google.env`; a auditoria em arquivo usa `GOOGLE_CONTATOS_AUDITORIA_ARQUIVO=/auditoria/google-escrita.jsonl` com o mesmo volume. Detalhes no [README do conector](connectors/google-contatos/README.md#-escrita-opcional).

Os conectores Node também aceitam `MCP_HTTP_PORTA` (padrão `8080`), `MCP_LIMITE_POR_MINUTO` (chamadas por minuto por usuário, padrão `120`; `0` desliga; acima dele a resposta é `429`) e as variáveis `MCP_OAUTH_*` e `MCP_URL_PUBLICA` de [OAuth](#oauth-21-recomendado), cada conector no próprio `env/*.env`.

O `GOOGLE_REFRESH_TOKEN` é gerado **no seu computador** com `npm run google:auth` (precisa de navegador) e depois copiado para o servidor. Veja o [README do conector](connectors/google-contatos/README.md#-configuração-uma-vez).

## Exemplo com Docker Compose e Traefik

[Traefik](https://doc.traefik.io/traefik/) cuidando do HTTPS (Let's Encrypt), um domínio para todos os conectores e um **segredo no caminho da URL** como controle de acesso mínimo. Troque `mcp.exemplo.com.br` pelo seu domínio e remova os serviços que não for usar.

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

  google-contatos:
    <<: *mcp
    image: ghcr.io/danielsdian/mcp-superlogica-imobiliarias/google-contatos:<versão>   # versão fixa; veja "Fixar uma versão"
    env_file: env/google.env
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
docker compose logs -f    # cada servidor mostra "pronto (http, porta 8080)", se a escrita está ligada e se há OAuth
```

URLs dos conectores no Claude (**Configurações > Conectores > Adicionar conector personalizado**), um conector por servidor:

```text
[https://mcp.exemplo.com.br/](https://mcp.exemplo.com.br/)<MCP_PATH_TOKEN>/erp/mcp
[https://mcp.exemplo.com.br/](https://mcp.exemplo.com.br/)<MCP_PATH_TOKEN>/google/mcp
```

## OAuth 2.1 (recomendado)

Com OAuth, o Claude pede login na primeira vez que você adiciona o conector, e só entra quem está na lista. O conector é só *resource server*: confere o token (JWT) emitido por um provedor OAuth externo e não guarda nada. O provedor faz login e consentimento, e precisa ter:

- **Registro dinâmico de cliente** (DCR) ou CIMD, para o Claude se registrar sozinho; ou um cliente criado à mão, com o *Client ID* informado em **Configurações avançadas** ao adicionar o conector.
- Redirect `https://claude.ai/api/mcp/auth_callback` (e `http://localhost/callback` em qualquer porta, para o Claude Code).
- PKCE S256 e access token em **JWT assinado** (RS256, ES256 ou EdDSA) com `aud` igual à URL do conector. Auth0 (com uma *API* cujo identificador é a URL do conector), Keycloak e Authentik servem.

No `env/<conector>.env` (um conector por URL, então cada um tem a sua):

```bash
MCP_URL_PUBLICA=[https://mcp.exemplo.com.br/erp/mcp](https://mcp.exemplo.com.br/erp/mcp)     # exatamente a URL que vai no Claude
MCP_OAUTH_EMISSOR=[https://login.exemplo.com.br/](https://login.exemplo.com.br/)        # issuer, igual ao claim iss (com ou sem barra, como o provedor emite)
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

## WhatsApp

Uma dupla ponte + MCP por número. A ponte não tem porta nem rota no proxy; o MCP lê o mesmo volume, montado só para leitura. Detalhes e o passo a passo do vínculo no [README do conector](connectors/whatsapp/README.md).

```yaml
services:
  whatsapp-bridge:
    image: ghcr.io/danielsdian/mcp-superlogica-imobiliarias/whatsapp-bridge:<versão>   # versão fixa; veja "Fixar uma versão"
    restart: unless-stopped
    read_only: true
    command: ["-data", "/data", "-nome", "Leitura", "-eu", "Imobiliaria",
              "-audios", "30", "-transcricao", "http://whisper:8080/v1/audio/transcriptions"]   # opcionais
    volumes:
      - ./data/whatsapp:/data          # sessão do aparelho + messages.db: faça backup e proteja (chmod 700)
    networks: [default, interna]       # default: internet para o WhatsApp; interna: o whisper

  whatsapp-mcp:
    image: ghcr.io/danielsdian/mcp-superlogica-imobiliarias/whatsapp-mcp:<versão>      # versão fixa; veja "Fixar uma versão"
    restart: unless-stopped
    read_only: true
    tmpfs:
      - /tmp
      - /data/session:mode=000         # esconde as chaves da sessão do MCP
    volumes:
      - ./data/whatsapp:/data:ro
    environment:
      WA_DB: /data/messages.db
      WA_EU: Imobiliaria
      WA_MCP_TOKEN: ${WA_MCP_TOKEN}
      WA_MCP_HOST: mcp.exemplo.com.br
      WA_TRANSCRICAO_URL: http://whisper:8080/v1/audio/transcriptions   # opcional: só para áudio ainda sem texto
    networks: [proxy, interna]
    labels:
      - traefik.enable=true
      - traefik.http.routers.mcp-whatsapp.rule=Host(`mcp.exemplo.com.br`) && PathPrefix(`/${WA_MCP_TOKEN}/`)
      - traefik.http.routers.mcp-whatsapp.entrypoints=websecure
      - traefik.http.routers.mcp-whatsapp.tls.certresolver=letsencrypt
      - traefik.http.services.mcp-whatsapp.loadbalancer.server.port=8765
```

A transcrição é opcional. Sem `-audios`/`-transcricao` na ponte e sem `WA_TRANSCRICAO_URL` no MCP, nada muda. Com `-transcricao`, a ponte transcreve cada áudio assim que o baixa, um por vez e sem limite de duração, e o texto aparece direto nas conversas e nas buscas. Um serviço local, sem saída de dados, com o [servidor do whisper.cpp](https://github.com/ggml-org/whisper.cpp/tree/master/examples/server) (baixe antes o modelo [`ggml-small.bin`](https://huggingface.co/ggerganov/whisper.cpp/tree/main) para `./data/whisper`, legível pelo uid 65534; `interna` é uma rede do compose com `internal: true`). Se optar por um serviço externo de transcrição (como OpenAI ou Groq), a voz dos clientes sai do seu servidor e exige base legal na LGPD. Use a imagem `ghcr.io/danielsdian/mcp-superlogica-imobiliarias/whisper` (amd64 e arm64), sem build no servidor. Ela é compilada no GitHub Actions a partir de [`docker/whisper.Dockerfile`](docker/whisper.Dockerfile): um ffmpeg mínimo e estático, que só converte os formatos de áudio do WhatsApp para WAV, e o `whisper-server` com todas as variantes de CPU, das quais o ggml carrega a mais rápida que o servidor suporta. Roda sem root (uid 65534) e com diretório de trabalho `/tmp`. O workflow acompanha as releases do whisper.cpp e do FFmpeg e recompila toda semana para trazer as correções do Debian. Cada build passa por um teste de ponta a ponta (áudio `.ogg` transcrito pelo contêiner só leitura) e sai com SBOM e atestado de proveniência. Fixe a versão e o digest; o serviço fica isolado em rede interna sem saída, só leitura e sem capacidades:

```yaml
  whisper:
    image: ghcr.io/danielsdian/mcp-superlogica-imobiliarias/whisper:v1.9.6-n8.1.4@sha256:<digest>   # docker buildx imagetools inspect
    restart: unless-stopped
    user: "65534:65534"
    command: ["-m", "/models/ggml-small.bin", "-l", "pt", "-t", "3", "--convert", "--tmp-dir", "/tmp",
              "--host", "0.0.0.0", "--port", "8080", "--inference-path", "/v1/audio/transcriptions"]
    volumes:
      - ./data/whisper:/models:ro
    read_only: true
    tmpfs: [/tmp]                      # o ffmpeg grava o WAV convertido aqui
    cap_drop: [ALL]
    security_opt: [no-new-privileges=true]
    networks: [interna]   # rede sem proxy: o serviço não fica exposto
```

Use o modelo `small` e `-t` com um núcleo a menos que a CPU. Numa CPU ARM de VPS (4 núcleos, `-t 3`), ele levou 28,6 s para 30 s de áudio, com o texto completo; o `large-v3-turbo-q5_0` levou 45,7 s e cortou o final. Como a velocidade fica perto do tempo real, um áudio de 10 minutos leva uns 10 minutos: por isso a ponte transcreve em segundo plano (espera 3 s por segundo de áudio), e o texto já está pronto quando o Claude lê a conversa. A transcrição sob demanda do MCP fica para os áudios que ainda não têm texto, com a mesma regra (mínimo `WA_TRANSCRICAO_TIMEOUT`, padrão 120 s); um áudio longo pedido assim pode passar do tempo que o cliente espera por uma ferramenta. Esses tempos são de um build otimizado para a CPU do servidor; a variante que o ggml escolhe ao iniciar aparece no log (`load_backend`), e vale medir de novo no seu servidor. Para atualizar, pegue a versão e o digest com `docker buildx imagetools inspect ghcr.io/danielsdian/mcp-superlogica-imobiliarias/whisper:latest`, troque no compose e rode `docker compose pull whisper && docker compose up -d whisper`.

O usuário da ponte (`nonroot`, uid 65532) precisa poder gravar em `./data/whatsapp`, e o do MCP (uid 10001) precisa poder ler. Sem `stripprefix`: o segredo chega ao contêiner. URL no Claude: `https://mcp.exemplo.com.br/<WA_MCP_TOKEN>/mcp`.

**Com OAuth** (recomendado), o MCP do WhatsApp usa as mesmas variáveis dos conectores Node ([OAuth 2.1](#oauth-21-recomendado)): troque `WA_MCP_TOKEN` por `MCP_URL_PUBLICA: https://mcp.exemplo.com.br/whatsapp/mcp`, `MCP_OAUTH_EMISSOR` e `MCP_OAUTH_USUARIOS`. O endpoint vira `/mcp`, sem segredo, e os labels passam a ser:

```yaml
      - traefik.http.routers.mcp-whatsapp.rule=Host(`mcp.exemplo.com.br`) && (PathPrefix(`/whatsapp`) || PathPrefix(`/.well-known/oauth-protected-resource/whatsapp`))
      - traefik.http.routers.mcp-whatsapp.middlewares=mcp-whatsapp-strip
      - traefik.http.middlewares.mcp-whatsapp-strip.stripprefix.prefixes=/whatsapp
```

Diferença dos conectores Node: um usuário fora da lista recebe `401`, não `403`. O limite de chamadas por minuto do WhatsApp fica no proxy (middleware `ratelimit` do Traefik).

## Operação

- **Atualizar:** troque a versão no `compose.yaml` (ou use `latest`, que acompanha a última release) e rode `docker compose pull && docker compose up -d`.
- **Voltar uma versão:** troque a tag por uma versão anterior ou `sha-<commit>` e rode `docker compose up -d`.
- **Compilar localmente em vez de baixar:** troque `image:` por `build: { context: <pasta-do-repositório>, dockerfile: docker/node.Dockerfile, args: { CONNECTOR: <conector> } }`.
- **Atualizar patches do sistema operacional nas imagens (manutenção):** as imagens base em `docker/node.Dockerfile` (`node:26-alpine`) e `connectors/whatsapp/mcp/Dockerfile` (`python:3.15-slim`) ficam fixadas por digest `@sha256`. Quando sair correção de segurança no Alpine (`busybox`/`ssl_client`) ou no Debian (`passwd`/`login.defs`) sem digest novo, bumpe `ALPINE_UPGRADE_REV` ou `DEBIAN_UPGRADE_REV` para invalidar o cache do BuildKit e confira as versões impressas no log do build (`dpkg-query` no Debian). Em caso de atraso de espelho entre arquiteturas (como `aarch64` no Alpine 3.25 em `2026-12-18`), o scan `amd64` pode fechar antes do `arm64`.
- **Verificação de saúde:** toda imagem traz `HEALTHCHECK`, e `docker compose ps` mostra `healthy` ou `unhealthy` sem configuração no compose. Os conectores Node e o MCP do WhatsApp respondem `ok` em `GET /healthz` (fora do segredo e do OAuth; no WhatsApp, pela porta `WA_MCP_PORT`). A ponte do WhatsApp, sem porta, marca `<data>/saude` enquanto está conectada e vinculada, e `wa-bridge -saude` confere a marca: fica `unhealthy` antes do primeiro vínculo e depois de 3 minutos sem conexão. O whisper usa o `GET /health` do `whisper-server`, que só responde `200` com o modelo carregado; a checagem chama a porta `8080` do compose acima, então, com outra `--port`, sobrescreva o `healthcheck:` do serviço. O Traefik deixa de rotear para um contêiner `unhealthy`, e um serviço pode esperar outro com `depends_on: { whisper: { condition: service_healthy } }`. O Docker não reinicia contêiner `unhealthy` sozinho.
- **Trocar tokens:** edite o `env/<servidor>.env` e rode `docker compose up -d <servidor>` (recria só aquele container).
- **Trocar o segredo da URL:** novo `MCP_PATH_TOKEN` (ou `WA_MCP_TOKEN`, no WhatsApp sem OAuth), `docker compose up -d` e atualize os conectores no Claude.
- **Passar a usar OAuth:** configure o provedor, preencha as variáveis de [OAuth](#oauth-21-recomendado), troque os labels do Traefik e adicione o conector de novo no Claude com a URL sem o segredo.
- **Migrando da imagem única (`superlogica-imobiliarias-mcp`, até 0.3):** troque `image:` de cada serviço pela imagem do conector e remova `MCP_ENTRY` (cada imagem já sabe o que expor). Os arquivos `env/*.env` continuam iguais. O serviço `superlogica-crm` deixou de existir: remova-o.

## Segurança

- **Verifique a proveniência das imagens** antes de subir em produção: confira o atestado Sigstore com `gh attestation verify oci://ghcr.io/danielsdian/mcp-superlogica-imobiliarias/<conector>:<versão>` ([passo a passo no README](README.md#verify-releases)).
- **Prefira OAuth** ([acima](#oauth-21-recomendado)): o acesso passa a depender de login e da lista de usuários, e a URL deixa de ser segredo.
- **Sem OAuth, a URL do conector é uma credencial.** Com o segredo no caminho, quem tiver a URL acessa os dados. Ela fica **só** nas configurações de conectores do Claude e no `.env` do servidor: nunca no repositório, em issues, em capturas de tela, em documentos ou em projetos compartilhados. Troque o segredo periodicamente e desligue o log de acesso do proxy (a URL com o segredo apareceria nele).
- **Restrinja a origem** quando possível, por exemplo com uma allowlist de IPs no proxy liberando só os endereços de saída da Anthropic documentados para conectores.
- Revise o uso com o encarregado de LGPD antes de expor dados de clientes pela internet (veja [SECURITY.md](SECURITY.md#lgpd)).
