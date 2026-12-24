# Regras de Docker e publicação

Valem para `docker/` e `.github/workflows/docker.yml`.

- `node.Dockerfile` gera uma imagem por conector Node (`--build-arg CONNECTOR=<conector>`), com a entrada HTTP nativa do núcleo (`MCP_TRANSPORTE=http`, `packages/core/src/http-server.ts`) na porta 8080 (`/mcp`, `/healthz`).
- **Imagens base fixadas por digest** (`imagem:tag@sha256:...`), em todos os Dockerfiles. Ao mudar a tag, atualize o digest do índice multi-arquitetura.
- **Nada de `npm install -g` sem lock.** As dependências vêm do `package-lock.json` (`npm ci`).
- Contêineres rodam sem root (`USER node`) e sem segredos na imagem: credenciais só por variáveis de ambiente em tempo de execução.
- Imagens publicadas em `ghcr.io/danielsdian/mcp-superlogica-imobiliarias/<conector>` (amd64 e arm64) a cada push na `main`; nos PRs só há build amd64, sem push. Sistema novo ganha repositório próprio, com o `docker.yml` dele.
- Nenhum domínio, IP ou caminho real de servidor em arquivos versionados; use `mcp.exemplo.com.br`.

## Dependências e imagens

Conferido em `packages/core/test/arquitetura.test.ts`.

- lockfile sincronizado (`package-lock.json`) e na última versão estável;
- imagem base com tag estável (nada de `alpha`, `beta`, `rc`, `a2`) e digest;
- Alpine: `apk upgrade --no-cache` (com `ARG ALPINE_UPGRADE_REV`, sem misturar `edge`);
- imagem final enxuta: sem npm/npx/corepack/yarn (o build confere);
- mínimos das varreduras (14/12/2026 e 18/12/2026): `tar>=8.0.2`, `glob>=14.0.6`, `minimatch>=11.0.8` (se voltarem ao lockfile, use `overrides`) e, no Alpine 3.25 (`x86_64`), `busybox`/`ssl_client>=1.38.0-r12`.
