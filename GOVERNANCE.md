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

### Novos colaboradores

Ninguém recebe permissão de escrita, administração ou acesso a secrets sem revisão prévia do mantenedor: histórico de contribuições, identidade verificável, 2FA ativo na conta e necessidade concreta do acesso. A concessão é registrada neste documento por pull request e começa pelo menor nível que atende à tarefa.

## Licença

O código é distribuído sob a [GNU AGPL-3.0](LICENSE). O mantenedor detém os direitos autorais do projeto e pode oferecer licenças comerciais em paralelo; para isso, contribuições relevantes podem exigir um CLA (veja o [guia de contribuição](CONTRIBUTING.md#licença-e-autoria-das-contribuições)). Mudar a licença é decisão do mantenedor.

## Continuidade

Todo o necessário para trabalhar no projeto está neste repositório, e o servidor não depende de nenhum serviço do mantenedor. Qualquer pessoa pode fazer um fork e continuar o trabalho com todo o histórico, nos termos da AGPL-3.0.

## Mudanças neste documento

Por pull request, aprovado pelo mantenedor.
