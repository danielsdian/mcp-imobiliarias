# Regras de Docker e publicação

Valem para `docker/`, os Dockerfiles dos conectores e `.github/workflows/docker.yml`.

- `node.Dockerfile` gera uma imagem por conector Node (`--build-arg CONNECTOR=<conector>`), com o `supergateway` fazendo a ponte stdio → Streamable HTTP na porta 8080 (`/mcp`, `/healthz`). O WhatsApp tem Dockerfiles próprios em `connectors/whatsapp/{bridge,mcp}/`.
- **Imagens base fixadas por digest** (`imagem:tag@sha256:...`), em todos os Dockerfiles. Ao mudar a tag, atualize o digest do índice multi-arquitetura.
- **Nada de `npm install -g` ou `pip install` sem lock.** O `supergateway` vem de `docker/supergateway/` (`npm ci` com lockfile; versões forçadas em `overrides`), e o Python, de `requirements.txt` com hashes.
- Contêineres rodam sem root (`USER node`, `USER 10001`, distroless `nonroot`) e sem segredos na imagem: credenciais só por variáveis de ambiente em tempo de execução.
- Imagens publicadas em `ghcr.io/danielsdian/mcp-imobiliarias/<conector>` (amd64 e arm64) a cada push na `main`; nos PRs só há build amd64, sem push. Novo conector entra na matriz de `docker.yml` e em [DOCKER.md](../DOCKER.md).
- Nenhum domínio, IP ou caminho real de servidor em arquivos versionados; use `mcp.exemplo.com.br`.
