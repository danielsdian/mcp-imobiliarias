## Resumo

Descreva a mudança e cite a issue relacionada (ex.: `Closes #12`).

## Tipo de mudança

- [ ] Correção de bug
- [ ] Nova ferramenta ou fonte de dados (somente leitura)
- [ ] Melhoria na máscara de dados ou na segurança
- [ ] Documentação
- [ ] CI, dependências ou Docker

## Servidor afetado

- [ ] `superlogica-erp` (`connectors/superlogica-erp/src/`)
- [ ] `superlogica-crm` (`connectors/superlogica-crm/src/`)
- [ ] `google-contatos` (`connectors/google-contatos/src/`)
- [ ] `whatsapp` (`connectors/whatsapp/`)
- [ ] Núcleo compartilhado (`packages/core/src/`)
- [ ] Outra

## Checklist

- [ ] `npm run typecheck && npm test && npm run build` passa localmente.
- [ ] Continua **somente leitura**: só GET, rotas fixas, sem URL vinda do modelo.
- [ ] Campos sensíveis novos são mascarados e têm teste.
- [ ] Nenhum token, dado pessoal real ou dado de um ambiente específico (domínio, caminho, nome) foi incluído.
- [ ] README, `.env.example`, `DOCKER.md` e a seção `Não lançado` do CHANGELOG foram atualizados, quando aplicável.
