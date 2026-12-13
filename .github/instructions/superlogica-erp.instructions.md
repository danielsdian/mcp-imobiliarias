---
applyTo: "connectors/superlogica-erp/**"
---

Siga [`connectors/superlogica-erp/AGENTS.md`](../../connectors/superlogica-erp/AGENTS.md): rotas só em `READ_ONLY_PATHS`/`FINANCEIRO_PATHS`, datas em MM/DD/AAAA via `toSuperlogicaDate()`, paginação local com `paginarLocalmente` quando a API ignora `itensPorPagina`, e teste com `mockFetch` para cada ferramenta nova. Escrita só em `src/escrita/`, desligada por padrão, com prévia, confirmação e auditoria.
