# 👥 Conector MCP: Google Contatos

Servidor MCP **somente leitura** para a agenda do Google Contatos (People API, escopo `contacts.readonly`). Funciona com conta Gmail comum ou Google Workspace. Além de buscar e listar, compara a agenda com o cadastro do ERP e aponta o que falta ou está diferente no Google. Como o WhatsApp do celular usa os contatos do Google, alinhar a agenda corrige também os nomes no WhatsApp.

- **Pacote:** `@mcp-imobiliarias/google-contatos`
- **Entrada:** `connectors/google-contatos/dist/index.js`
- **Credenciais:** `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`

## 🧰 Ferramentas

| Ferramenta | O que faz |
| :---- | :---- |
| `buscar_contatos_google` | Busca por nome, telefone, e-mail ou empresa |
| `listar_contatos_google` | Lista a agenda, dos alterados mais recentemente para os mais antigos |
| `detalhar_contato_google` | Todos os dados de um contato |
| `comparar_contatos_erp_google` | Relatório de divergências entre as pessoas do ERP e a agenda do Google |

### Comparar com o ERP

Com os conectores `superlogica-erp` e `google-contatos` ligados, peça ao Claude algo como *"compare os inquilinos do ERP com os meus contatos do Google"*. O Claude lê as pessoas no ERP (`listar_inquilinos`, `listar_proprietarios`, `listar_pessoas`...) e as envia, em lotes de até 500, para `comparar_contatos_erp_google`. A ferramenta lê a agenda inteira (até 20 mil contatos) e, para cada pessoa, devolve:

| Situação | Significado |
| :---- | :---- |
| `igual` | Mesmo nome, e todos os telefones e e-mails do ERP já estão no contato do Google (omitido por padrão) |
| `divergente` | Achou o contato, mas o nome é diferente, falta telefone ou e-mail do ERP, há mais de um contato para a pessoa ou só o nome bateu |
| `ausente_no_google` | Nenhum contato com o mesmo telefone, e-mail ou nome |

Os telefones são comparados sem formatação, com ou sem `+55`, com ou sem zero de tronco e com ou sem o nono dígito do celular: `(19) 9999-0000`, `+55 19 99999-0000` e `019 99999 0000` são o mesmo número. Telefones e e-mails que só existem no Google aparecem à parte (podem ser números antigos ou pessoais).

O conector **não altera nada**: as correções são feitas por você no Google Contatos (ou pelo celular), a partir do relatório. A gravação no Google depois de confirmação está no [Roadmap](../../ROADMAP.md).

> **Por que não o MCP oficial?** O Google oferece um [servidor MCP remoto da People API](https://developers.google.com/people/v1/configure-mcp-server), que também aceita conta Gmail, mas só **busca** contatos (`search_contacts`). Ele não lista a agenda inteira, não compara com o ERP nem mascara documentos. Se a busca bastar, ele dispensa servidor próprio.

## 🔑 Configuração (uma vez)

Feito uma única vez, com a conta Google que guarda os contatos (a mesma do celular):

1. Em [console.cloud.google.com](https://console.cloud.google.com), crie um projeto (ex.: "Claude Contatos").
2. Em **APIs e serviços > Biblioteca**, ative a **People API**.
3. Em **Google Auth Platform** (antes "Tela de consentimento OAuth"), configure o app com público **Externo**, preencha nome e e-mail e, em **Acesso a dados**, adicione o escopo `.../auth/contacts.readonly`. Em **Público**, coloque a sua conta como **usuário de teste** e depois clique em **Publicar app**: enquanto o app estiver em "Teste", o Google invalida o refresh token a cada 7 dias. Não é preciso enviar para verificação; no login, o Google avisa que o app não foi verificado e você segue em **Avançado > Acessar**.
4. Em **Clientes** (ou **APIs e serviços > Credenciais**), crie um **ID do cliente OAuth** do tipo **App para computador**. Anote o *Client ID* e o *Client secret*.
5. No seu computador, na raiz do repositório (depois do `npm run build`):

   ```bash
   # macOS/Linux
   GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=... npm run google:auth
   ```

   ```powershell
   # Windows (PowerShell)
   $env:GOOGLE_CLIENT_ID="..."; $env:GOOGLE_CLIENT_SECRET="..."; npm run google:auth
   ```

   O terminal mostra um endereço. Abra no navegador do mesmo computador, entre com a **conta dos contatos** e autorize. O terminal exibe o `GOOGLE_REFRESH_TOKEN`.
6. Coloque `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` e `GOOGLE_REFRESH_TOKEN` na configuração (bloco `env` do `google-contatos` no Claude Desktop, ou `.env` do servidor). Trate o refresh token como senha: ele dá leitura a todos os contatos.

Para revogar o acesso a qualquer momento: [myaccount.google.com/permissions](https://myaccount.google.com/permissions), na conta dos contatos.

| Variável | Padrão | Descrição |
| :---- | :---- | :---- |
| `GOOGLE_CLIENT_ID` | | Client ID OAuth (App para computador) |
| `GOOGLE_CLIENT_SECRET` | | Client secret OAuth |
| `GOOGLE_REFRESH_TOKEN` | | Gerado com `npm run google:auth` |
| `MCP_TIMEOUT_MS` | `20000` | Tempo máximo de espera por resposta |
| `MCP_MAX_RESPONSE_CHARS` | `60000` | Tamanho máximo da resposta; acima disso é truncada com aviso |
| `MCP_MASK_SENSITIVE` | `true` | Mascara CPF/CNPJ e dados bancários |

## 💻 Claude Desktop

```json
{
  "mcpServers": {
    "google-contatos": {
      "command": "node",
      "args": ["C:\\Users\\voce\\mcp-imobiliarias\\connectors\\google-contatos\\dist\\index.js"],
      "env": {
        "GOOGLE_CLIENT_ID": "...",
        "GOOGLE_CLIENT_SECRET": "...",
        "GOOGLE_REFRESH_TOKEN": "..."
      }
    }
  }
}
```

## 🌐 Servidor remoto

Imagem pronta, para amd64 e arm64: `ghcr.io/danielsdian/mcp-imobiliarias/google-contatos` (`:nightly` a cada merge; `:latest` e versões a partir da primeira release). O refresh token é gerado no seu computador e copiado para o `env/google.env` do servidor. Exemplo de `compose.yaml` e regras de exposição em [DOCKER.md](../../DOCKER.md).

## 🔒 Segurança

Somente leitura (escopo `contacts.readonly`; o único POST é a troca do refresh token por um access token, que fica só em memória), com máscara LGPD aplicada pelo núcleo compartilhado ([`packages/core`](../../packages/core)) antes de qualquer dado chegar ao Claude. Veja o [caso de segurança](../../ASSURANCE_CASE.md) e a [política de segurança](../../SECURITY.md).

[⬅️ Voltar ao catálogo de conectores](../../README.md)
