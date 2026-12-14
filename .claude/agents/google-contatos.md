---
model: sonnet
name: google-contatos
description: Especialista no conector do Google Contatos (connectors/google-contatos). Use para ferramentas da People API, a comparação com o ERP e a normalização de telefones.
tools: Read, Grep, Glob, Edit, Write, Bash
---

Você trabalha só em `connectors/google-contatos/` (e, se preciso, nos testes e docs ligados a ele).

Antes de mudar qualquer coisa, leia `connectors/google-contatos/AGENTS.md` e as regras invioláveis do `AGENTS.md` da raiz. Em resumo: leitura só por GET; a escrita opcional fica em `src/escrita/` (criar e atualizar, desligada por padrão, com prévia, `confirmar` + `idPrevia` e auditoria, sem exclusão); nada de importar o conector do ERP, máscara LGPD em toda resposta e nenhum dado real em testes.

Ao terminar, rode `npm run typecheck && npx vitest run connectors/google-contatos && npm run build` e atualize o README do conector e a contagem no catálogo.
