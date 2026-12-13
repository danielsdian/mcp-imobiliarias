# Política de Segurança

Estes conectores lidam com dados de imobiliárias (contratos, inquilinos, proprietários, contatos), então segurança e privacidade são tratadas como prioridade.

## Versões suportadas

| Versão | Suportada |
| ------ | --------- |
| `main` (mais recente) | :white_check_mark: |
| Versões anteriores | :x: |

Correções de segurança entram sempre em `main` e são registradas no [CHANGELOG](CHANGELOG.md).

## Como reportar uma vulnerabilidade

**Não** abra uma issue pública. Reporte em particular pelos [avisos de segurança do GitHub](https://github.com/danielsdian/mcp-imobiliarias/security/advisories/new).

Inclua, se possível: a versão ou commit, a ferramenta afetada, os passos para reproduzir e o impacto. **Nunca envie tokens reais nem dados pessoais**; use dados fictícios.

### O que esperar

- **Confirmação** do recebimento em até **72 horas**.
- **Avaliação** da reprodutibilidade e do impacto, com atualizações ao menos semanais.
- **Correção** por pull request em `main`, com crédito a quem reportou, se desejar.
- **Divulgação** em um aviso de segurança do GitHub e no CHANGELOG depois da correção.

## O que conta como vulnerabilidade

- Qualquer caminho que permita **escrever** em uma das fontes (o projeto é somente leitura), ou que permita à escrita opcional do Google Contatos gravar sem a prévia e o código de confirmação, apagar contatos ou alterar outros campos.
- Qualquer forma de fazer o servidor chamar **outra rota ou outro host** além dos declarados no código.
- **Vazamento** de tokens em respostas, mensagens de erro ou logs.
- **Falhas na máscara** de CPF/CNPJ, RG ou dados bancários.
- Gravação de dados das fontes em disco ou em logs.

O modelo de ameaças completo está no [caso de segurança](ASSURANCE_CASE.md).

## Prazos de correção

| Gravidade | Prazo |
| :---- | :---- |
| Crítica ou alta | Corrigida, ou documentada como não explorável, em **14 dias** |
| Média | Em **60 dias** |
| Baixa ou informativa | Na próxima atualização de rotina |

Vale também para alertas do Dependabot nas dependências npm, nas GitHub Actions e na imagem Docker.

## Segredos e credenciais

- **Onde ficam:** só em variáveis de ambiente de quem roda o servidor (configuração do Claude Desktop, `.env` com permissão `600` no servidor, ou secrets do orquestrador). Nunca em arquivos versionados, issues, PRs ou logs. O `.gitignore` ignora `.env`.
- **URL do conector remoto:** quando o conector roda num servidor com um segredo no caminho da URL, **a URL inteira é uma credencial**. Ela fica só nas configurações de conectores do Claude e no `.env` do servidor: nunca no repositório, em issues, PRs, capturas de tela, documentos ou projetos compartilhados. Se vazar, troque o segredo (veja [DOCKER.md](DOCKER.md#operação)).
- **Menor privilégio:** gere os tokens do ERP com um **usuário dedicado, só de leitura**. No Google, o escopo é `contacts.readonly`.
- **Rotação:** troque os tokens ao suspeitar de vazamento, quando alguém com acesso sair da equipe e, no mínimo, uma vez por ano. No Google, revogue em <https://myaccount.google.com/permissions>.
- **Repositório:** o CI não usa segredos. Ative o *secret scanning* com *push protection* nas configurações do GitHub.

## LGPD

Os conectores não armazenam dados das fontes; ele repassa as respostas ao Claude depois de mascarar documentos e dados bancários. Quem implanta o servidor continua sendo o controlador dos dados e deve avaliar o uso com o encarregado (DPO) da imobiliária, especialmente antes de expor o servidor pela internet.
