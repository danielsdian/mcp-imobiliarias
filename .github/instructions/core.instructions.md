---
applyTo: "packages/core/**"
---

Siga [`packages/core/AGENTS.md`](../../packages/core/AGENTS.md): `getJson()` é o único acesso HTTP (só GET), toda regra de máscara tem teste positivo e negativo em `test/mask.test.ts`, e uma mudança aqui exige rodar a suíte inteira (`npm test`).
