---
applyTo: ".github/workflows/*.yml"
---

Fixe todo `uses:` no SHA completo do commit, com a versão num comentário no fim da linha (o Dependabot mantém atualizado). Use `persist-credentials: false` nos checkouts e as `permissions` mínimas, declaradas por job quando diferirem. Instalações no CI seguem o lock (`npm ci`, `pip install --require-hashes`). Os checks exigidos pelo ruleset (`.github/rulesets/main.json`) são `test (22)`, `test (24)`, `markdown` e `Dependency review`: ao renomear um job, atualize o ruleset. Nunca use `[skip ci]`.
