---
applyTo: "docker/**,**/Dockerfile,.github/workflows/docker.yml"
---

Siga [`docker/AGENTS.md`](../../docker/AGENTS.md): imagens base por digest, dependências só com lockfile (`npm ci`, `pip --require-hashes`), contêineres sem root e sem segredos, e nenhum domínio ou caminho real.
