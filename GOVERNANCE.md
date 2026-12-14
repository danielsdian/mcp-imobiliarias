# Governança

O mcp-imobiliarias é um projeto pequeno, com um único mantenedor. Este documento explica quem decide, como as decisões são tomadas e como o projeto continua se o mantenedor ficar indisponível.

## Papéis

| Papel | Quem | Responsabilidades |
| :---- | :---- | :---- |
| **Mantenedor** | [@danielsdian](https://github.com/danielsdian) | Define a direção e o [roadmap](ROADMAP.md), revisa e faz o merge de todo PR (veja [`CODEOWNERS`](.github/CODEOWNERS)), faz a triagem de issues, trata relatos de segurança conforme a [SECURITY.md](SECURITY.md) e administra as configurações do repositório. |
| **Contribuidores** | Qualquer pessoa que abra uma issue ou PR | Seguem o [guia de contribuição](CONTRIBUTING.md) e o [código de conduta](CODE_OF_CONDUCT.md), e mantêm as verificações automáticas verdes. |
| **Assistentes de IA** | Claude Code, Copilot, Codex, Cursor, Gemini CLI | Trabalham sob direção humana e seguem o [`AGENTS.md`](AGENTS.md). As mudanças deles passam pelo mesmo PR, CI e revisão; nunca fazem merge sozinhos. |

## Decisões

- O mantenedor toma a decisão final, depois de discutir na issue ou no PR.
- Mudanças chegam a `main` só por pull request com o CI verde.
- Mudanças grandes (fonte de dados nova, transporte novo, **qualquer forma de escrita**) começam por uma issue para combinar a abordagem.
- Divergências são resolvidas pelo mérito, sempre sob o código de conduta.

## Acesso a recursos sensíveis

O repositório não tem segredos: o CI roda sem tokens. Tokens das APIs pertencem a quem implanta o servidor e nunca passam pelo repositório. Só o mantenedor tem acesso de administração e aos relatos privados de vulnerabilidade.

## Licença

O código é distribuído sob a [GNU AGPL-3.0](LICENSE). O mantenedor detém os direitos autorais do projeto e pode oferecer licenças comerciais em paralelo; para isso, contribuições relevantes podem exigir um CLA (veja o [guia de contribuição](CONTRIBUTING.md#licença-e-autoria-das-contribuições)). Mudar a licença é decisão do mantenedor.

## Continuidade

Todo o necessário para trabalhar no projeto está neste repositório, e o servidor não depende de nenhum serviço do mantenedor. Qualquer pessoa pode fazer um fork e continuar o trabalho com todo o histórico, nos termos da AGPL-3.0.

### Se o mantenedor ficar indisponível

**Situação atual, dita sem rodeios:** o projeto tem um único mantenedor ([@danielsdian](https://github.com/danielsdian)) e **nenhum sucessor ou segundo mantenedor designado**. Por isso, hoje o projeto **não** consegue seguir com merges, releases e respostas a relatos de vulnerabilidade durante uma semana sem ele. O que acontece nesse período:

| Área | Sem o mantenedor |
| :---- | :---- |
| Issues | Continuam abertas e podem ser abertas e comentadas por qualquer pessoa; ninguém as tria nem fecha. |
| Mudanças | PRs podem ser enviados e o CI roda sozinho, mas ninguém tem permissão para fazer merge na `main`. |
| Releases e imagens | O release-please mantém o PR de release aberto e o Dependabot abre PRs; nada é publicado até o mantenedor fazer o merge do PR de release. |
| Relatos de vulnerabilidade | Ficam no relato privado do GitHub, sem resposta, até o mantenedor voltar (o prazo de 72 horas do [SECURITY.md](SECURITY.md) não é cumprido). |
| Quem usa o projeto | Nada deixa de funcionar: as imagens e extensões já publicadas continuam disponíveis e nenhum serviço do mantenedor é necessário. Quem precisar de uma correção pode fazer um fork (AGPL-3.0). |

**O que falta para cumprir uma semana de continuidade:** o mantenedor escolher uma pessoa de confiança que, passando pelos critérios de avaliação da seção *Permissões elevadas para novos colaboradores* e por aprovação prévia, receba permissão de escrita e de publicação, e registrar essa pessoa e a data de revisão neste documento por pull request. O acesso é concedido pelos meios do próprio GitHub (convite de colaborador ou de organização); senhas, códigos de recuperação e a localização deles **não** são registrados neste repositório. Enquanto isso não acontecer, este documento permanece como o registro honesto da lacuna.

## Mudanças neste documento

Por pull request, aprovado pelo mantenedor.
