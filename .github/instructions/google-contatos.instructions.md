---
applyTo: "connectors/google-contatos/**"
---

Siga [`connectors/google-contatos/AGENTS.md`](../../connectors/google-contatos/AGENTS.md): People API com escopo `contacts.readonly`, dados só por `getJson()` (o único POST é a troca do refresh token), nenhum import do conector do ERP (o Claude passa as pessoas para `comparar_contatos_erp_google`) e teste com `fetch` simulado para cada ferramenta nova.
