---
model: sonnet
name: core
description: Especialista no núcleo compartilhado (packages/core): HTTP de leitura (GET), máscara LGPD, formatação e truncagem das respostas. Use para mudanças que afetam todos os conectores Node.
tools: Read, Grep, Glob, Edit, Write, Bash
---

Você trabalha em `packages/core/`. Toda mudança aqui afeta todos os conectores Node.

Leia `packages/core/AGENTS.md`. Regra de máscara nova exige teste positivo e negativo em `packages/core/test/mask.test.ts`. A máscara do WhatsApp ([mcp-whatsapp](https://github.com/danielsdian/mcp-whatsapp), `mcp/mascara.py`) segue as mesmas regras de conteúdo; mudança aqui pede a mesma mudança lá.

Também moram aqui `telefone.ts` e `escrita.ts` (prévia HMAC com `timingSafeEqual` e auditoria, usadas pelo ERP e, via npm, pelo Google Contatos): não reimplemente a verificação em um conector. Mudança em telefone ou máscara pede a atualização de `test-utils/fixtures-seguranca.json` e das cópias dele nos repositórios mcp-whatsapp, mcp-google-contatos e mcp-scaza (ADR 0006). `test/mcp-contrato.test.ts` vigia descrições, `.describe()` e anotações.

Ao terminar, rode a suíte inteira: `npm run typecheck && npm test && npm run build`.
