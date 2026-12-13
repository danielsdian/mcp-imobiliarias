---
applyTo: "connectors/google-contatos/**"
---

Siga [`connectors/google-contatos/AGENTS.md`](../../connectors/google-contatos/AGENTS.md): People API com escopo `contacts.readonly`, leitura só por `getJson()`, escrita opcional só em `src/escrita/` (criar e atualizar, com prévia, `confirmar` + `idPrevia` e auditoria, sem exclusão), nenhum import do conector do ERP (o Claude passa as pessoas para `comparar_contatos_erp_google`) e teste com `fetch` simulado para cada ferramenta nova.
