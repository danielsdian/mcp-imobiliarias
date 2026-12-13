# Caso de Segurança

Este documento explica por que os conectores Node (`superlogica-erp`, `superlogica-crm` e `google-contatos`) são seguros para o uso a que se destina: dar ao Claude acesso de **leitura** aos dados de uma imobiliária sem expor credenciais nem dados pessoais além do necessário.

## Modelo de ameaças

| Ativo | Ameaça | Exemplo |
| :---- | :---- | :---- |
| Dados do ERP e do CRM | Alteração ou exclusão indevida | Um prompt malicioso num campo de observação induz o modelo a "cancelar um contrato" |
| Dados pessoais (CPF, RG, conta bancária) | Exposição desnecessária ao modelo | Uma lista de contratos traz o CPF de todos os inquilinos |
| Tokens das APIs | Vazamento | Um erro da API ecoa os headers numa mensagem de erro |
| Servidor | Uso como proxy para outros hosts | Um argumento com `../` ou uma URL redireciona a chamada |
| Servidor remoto (fase 2) | Acesso por terceiros | Alguém descobre a URL do conector (que contém o segredo) e consulta os dados |

## Fronteiras de confiança

```text
Claude (não confiável: pode ser induzido por conteúdo de terceiros)
   │  argumentos validados por zod
   ▼
Servidor MCP (confiável)  ──  variáveis de ambiente (tokens)
   │  GET em rotas fixas
   ▼
APIs do ERP, do CRM e do Google (confiáveis quanto à autenticação; conteúdo das respostas não confiável)
```

Tudo o que vem do modelo e das respostas das APIs é tratado como dado, nunca como instrução ou rota.

## Argumentos de segurança

1. **Não há como escrever.** O código não tem cliente de dados com método diferente de GET (`getJson()` em `packages/core/src/http.ts`). Mesmo um token com permissão de escrita não consegue alterar nada por este servidor. Teste: `client.test.ts` verifica que `SuperlogicaClient` só expõe `get`; `server.test.ts` e `crm.test.ts` verificam que toda chamada é GET.
2. **Não há como escolher a rota.** As rotas do ERP vêm de uma lista fixa (`READ_ONLY_PATHS`); as do CRM e do Google são métodos fixos. Identificadores que entram no caminho são validados por expressão regular; o resto vai na query string, codificado. Teste: ids como `../leads` são recusados sem chamar a rede.
3. **Dados sensíveis são mascarados antes de sair.** `maskSensitive()` age por nome de campo (CPF, CNPJ, RG, agência, conta, PIX, linha digitável, senha, token) e por conteúdo (CPF/CNPJ em texto livre, com dígito verificador para não esconder telefones). Teste: `mask.test.ts`.
4. **Tokens não vazam.** Mensagens de erro incluem só o status e um trecho do corpo da resposta, nunca os headers enviados. Teste: `client.test.ts` confere que o token não aparece no erro.
5. **Nada é armazenado.** Não há banco, cache em disco nem log de respostas. O único estado em memória é o token de acesso temporário do Google.
6. **Entradas limitadas.** Todos os argumentos têm esquema zod com tipos e limites (tamanho de texto, `perPage` máximo, formatos de data), e respostas grandes são truncadas.
7. **Menor privilégio nas credenciais.** A documentação orienta usuários dedicados e só de leitura no ERP e no CRM, e o escopo `contacts.readonly` no Google.
8. **Isolamento entre sistemas.** Cada servidor roda em processo (ou container) próprio e recebe só as credenciais do seu sistema. Um problema num deles não expõe os tokens dos outros.
9. **Cadeia de suprimentos.** Poucas dependências (`@modelcontextprotocol/sdk`, `zod`), lockfile versionado, GitHub Actions fixadas por SHA, Dependabot semanal e imagem Docker com usuário sem privilégios.

## Fraquezas tratadas (CWE)

| CWE | Tratamento |
| :---- | :---- |
| CWE-22 / CWE-918: travessia de caminho e SSRF | Rotas fixas, ids validados, hosts definidos por configuração com HTTPS obrigatório |
| CWE-200 / CWE-359: exposição de informação pessoal | Máscara LGPD em todas as respostas e erros |
| CWE-532: dados sensíveis em logs | Logs só em stderr, sem conteúdo de respostas nem tokens |
| CWE-798: credenciais no código | Credenciais só por variáveis de ambiente; `.env` no `.gitignore` |
| CWE-20: validação de entrada | Esquemas zod com limites em todas as ferramentas |

## Riscos conhecidos

- **Nomes, telefones e e-mails continuam visíveis**, porque são necessários para o trabalho. Quem implanta decide se isso é adequado ao seu caso.
- **O modelo vê o que as ferramentas devolvem.** Respostas podem conter texto escrito por terceiros (observações, descrições de leads). O servidor não executa nada com base nisso, mas o cliente (Claude) deve continuar pedindo confirmação ao usuário para ações em outras ferramentas.
- **No servidor remoto**, a segurança depende da camada na frente (TLS, autenticação). Um segredo no caminho da URL é uma proteção mínima; o plano é OAuth 2.1 (veja [docs/ARQUITETURA.md](docs/ARQUITETURA.md#fase-2-em-andamento-remoto-em-um-servidor)).

## Revisões

| Data | Escopo | Resultado |
| :---- | :---- | :---- |
| 2026-12-13 | Versão 0.3.0 (três servidores: ERP, CRM, Google Contatos) | Argumentos acima verificados pelos testes automatizados; nenhuma pendência aberta |
| 2026-12-13 | Versão 0.4.0 (monorepo `mcp-imobiliarias`, uma imagem por conector) | Só mudou a organização do código; mesmos testes, todos passando. O conector do WhatsApp terá revisão própria ao ser importado |
