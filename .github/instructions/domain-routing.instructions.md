---
applyTo: "**"
---

# Roteamento por domínio

Carregue só as regras do domínio que você está editando; nunca todos os domínios para uma mudança.

| Domínio | Arquivos | Regras |
| :---- | :---- | :---- |
| **ERP Superlógica** | `connectors/superlogica-erp/**` | [`connectors/superlogica-erp/AGENTS.md`](../../connectors/superlogica-erp/AGENTS.md) |
| **Google Contatos** | `connectors/google-contatos/**` | [`connectors/google-contatos/AGENTS.md`](../../connectors/google-contatos/AGENTS.md) |
| **WhatsApp** | `connectors/whatsapp/**` | [`connectors/whatsapp/AGENTS.md`](../../connectors/whatsapp/AGENTS.md) |
| **Núcleo** | `packages/core/**` | [`packages/core/AGENTS.md`](../../packages/core/AGENTS.md) |
| **Docker** | `docker/**`, `**/Dockerfile`, `.github/workflows/docker.yml` | [`docker/AGENTS.md`](../../docker/AGENTS.md) |
| **Workflows** | `.github/workflows/*.yml` | `.github/instructions/workflows.instructions.md` |
| **Documentação** | `**/*.md` | `.github/instructions/docs.instructions.md` |

Boas práticas para modelos com contexto pequeno:

- Não abra arquivos grandes inteiros: `package-lock.json`, `go.sum` e os `requirements*.txt` com hashes são gerados. Busque com `grep` ou leia trechos.
- Rode a validação local do domínio (no `AGENTS.md` dele) em vez de ler o YAML do CI.
