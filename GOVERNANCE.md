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

O repositório não tem segredos: o CI roda sem tokens. Tokens das APIs pertencem a quem implanta o servidor e nunca passam pelo repositório. Quem tem acesso a recursos sensíveis:

| Recurso | Quem tem acesso |
| :---- | :---- |
| Administração do repositório e secrets | [@danielsdian](https://github.com/danielsdian) |
| Merge na `main`, releases e publicação das imagens no GHCR | [@danielsdian](https://github.com/danielsdian) |
| Relatos privados de vulnerabilidade | [@danielsdian](https://github.com/danielsdian) |

### Permissões elevadas para novos colaboradores

Todo colaborador é **avaliado e aprovado pelo mantenedor antes** de receber permissão elevada: escrita no repositório, administração, acesso a secrets ou poder de publicar (merge, releases, imagens, pacotes). Enviar PRs, abrir issues e comentar não exigem permissão nem avaliação.

**Critérios de avaliação** (todos precisam ser atendidos; a lista é uma proposta e pode mudar por pull request):

1. **Histórico:** contribuições aceitas e de qualidade, em um período que mostre constância (referência: pelo menos 3 PRs mesclados em 60 dias), sem violações do [código de conduta](CODE_OF_CONDUCT.md).
2. **Identidade verificável:** conta do GitHub com identidade reconhecível e commits assinados (DCO).
3. **Conta protegida:** autenticação em dois fatores ativa; commits ou tags assinados quando o mantenedor pedir.
4. **Necessidade concreta:** uma tarefa que só se resolve com a permissão pedida (por exemplo, triagem de issues pede *Triage*; revisar e mesclar pede *Write*).
5. **Compreensão das regras:** leu e concorda com [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md) e as regras invioláveis de [AGENTS.md](AGENTS.md) (leitura e escrita separadas, máscara LGPD, nenhum segredo).
6. **Menor privilégio:** a concessão começa pelo menor nível que atende à tarefa, vale por prazo definido (revisão a cada 6 meses) e é revogada quando a necessidade termina ou a conta fica inativa por mais de 6 meses.

**Processo:** a pessoa (ou quem a indica) pede em uma issue; o mantenedor confere os critérios na própria issue e decide; se aprovar, registra a concessão (pessoa, nível, data de revisão) neste documento por pull request e só então altera a permissão no GitHub. Acesso a secrets e administração nunca é concedido a quem não passou por todos os critérios, e o mantenedor pode revogar qualquer permissão a qualquer momento.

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
