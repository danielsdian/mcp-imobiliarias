---
applyTo: ".github/workflows/*.yml"
---

Fixe todo `uses:` no SHA completo do commit, com a versão num comentário no fim da linha (o Dependabot mantém atualizado). Única exceção: os workflows reutilizáveis do `slsa-framework/slsa-github-generator`, que só funcionam referenciados por tag (`@vX.Y.Z`). Jobs que compilam artefatos de release não recebem `id-token: write` nem `attestations: write`: a proveniência sai dos geradores SLSA isolados. Use `persist-credentials: false` nos checkouts e as `permissions` mínimas, declaradas por job quando diferirem. Instalações no CI seguem o lock (`npm ci`, `pip install --require-hashes`). Os checks exigidos pelo ruleset (`.github/rulesets/main.json`) são `test (22)`, `test (24)`, `markdown` e `Dependency review`: ao renomear um job, atualize o ruleset. Nunca use `[skip ci]`.
