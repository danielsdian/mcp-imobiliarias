---
description: Checklist de segurança sobre as mudanças pendentes (SPDX, HTTP, máscara, HMAC)
---

Revise as mudanças pendentes da branch atual (`git diff main...HEAD` e `git diff`) com este checklist e responda com achados por arquivo (`arquivo:linha`):

<!-- REUSE-IgnoreStart -->
1. **SPDX:** todo arquivo novo `.ts`, `.py`, `.go` ou `.sh` começa com `SPDX-License-Identifier: AGPL-3.0-only` na linha 1.
<!-- REUSE-IgnoreEnd -->
2. **HTTP somente leitura:** fora de `escrita/` e da troca de token OAuth do Google, não há `POST`, `PUT`, `PATCH` ou `DELETE`. Leituras passam por `getJson()`.
3. **Rotas fixas:** nenhuma ferramenta recebe URL, caminho ou método do modelo; ids no caminho são validados com `[A-Za-z0-9_-]`.
4. **Máscara LGPD:** toda resposta passa por `formatResult()` → `maskSensitive()`; campos sensíveis novos têm teste em `mask.test.ts`.
5. **Escrita:** prévia, confirmação (`confirmar` + id de prévia), HMAC, expiração e auditoria sem texto livre.
6. **Segredos e dados reais:** nenhum token, `.env`, domínio, IP privado ou dado de imobiliária real no diff.

Não corrija nada automaticamente; liste os achados e pergunte antes de alterar arquivos.
