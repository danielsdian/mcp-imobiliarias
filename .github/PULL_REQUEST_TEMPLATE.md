## Resumo

Descreva a mudança e cite a issue relacionada (ex.: `Closes #12`).

## Tipo de mudança

- [ ] Correção de bug
- [ ] Nova ferramenta ou fonte de dados
- [ ] Melhoria na máscara de dados ou na segurança
- [ ] Documentação
- [ ] CI, dependências ou Docker

## Servidor afetado

- [ ] `superlogica-erp` (`connectors/superlogica-erp/src/`)
- [ ] Núcleo compartilhado (`packages/core/src/`)
- [ ] Outra

## Checklist

- [ ] `npm run typecheck && npm test && npm run build` passa localmente.
- [ ] Todos os commits têm assinatura verificada e sign-off (`git commit -S -s`) e os arquivos novos têm o cabeçalho SPDX.
- [ ] Leitura só por GET e escrita só com rotas fixas, prévia, confirmação e auditoria; nenhuma URL ou rota vinda do modelo.
- [ ] Campos sensíveis novos são mascarados e têm teste.
- [ ] Nenhum token, dado pessoal real ou dado de um ambiente específico (domínio, caminho, nome) foi incluído.
- [ ] O título do PR segue Conventional Commits (`feat(erp): ...`, `fix(core): ...`): ele gera a versão e o CHANGELOG.
- [ ] README, `.env.example` e `DOCKER.md` foram atualizados, quando aplicável.
