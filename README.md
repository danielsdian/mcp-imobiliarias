# Superlógica Imobiliárias MCP

Servidor [MCP (Model Context Protocol)](https://modelcontextprotocol.io) que permite ao Claude **consultar** três fontes de dados da imobiliária:

- **ERP Superlógica Imobiliárias:** contratos, imóveis administrados, encargos/IPTU, manutenções, vistorias e despesas.
- **CRM Superlógica (Arbo Imóveis):** imóveis com descrição completa e fotos, condomínios, proprietários e leads.
- **Google Contatos:** a agenda compartilhada pelos celulares da equipe.

Cada fonte é opcional: só aparecem no Claude as ferramentas das fontes que têm credenciais configuradas.

> **Somente leitura.** O servidor não tem nenhum código capaz de criar, alterar ou apagar dados. As APIs de dados são chamadas só com `GET`, em rotas fixas no código. O único `POST` do projeto é a troca do refresh token do Google por um token de acesso temporário, que é como o OAuth do Google funciona.

## O que o Claude consegue consultar

### ERP Superlógica

| Ferramenta | O que faz | Rota da API |
|---|---|---|
| `listar_contratos` | Contratos por status, imóvel, inquilino ou proprietário | `GET /contratos` |
| `historico_contrato` | Histórico de um contrato | `GET /contratos/historico` |
| `listar_imoveis` | Imóveis, com busca textual e filtro de status | `GET /imoveis` |
| `listar_cidades` | Cidades com imóveis cadastrados | `GET /imoveis/cidades` |
| `listar_bairros` | Bairros com imóveis cadastrados | `GET /imoveis/bairros` |
| `listar_encargos_imovel` | Encargos (IPTU, condomínio etc.) de um imóvel | `GET /imoveis/encargos` |
| `listar_lancamentos_iptu` | Lançamentos de IPTU | `GET /imoveis/lancamentosiptu` |
| `listar_manutencoes` | Chamados de manutenção | `GET /manutencoes` |
| `listar_vistorias` | Vistorias de entrada, saída ou periódicas | `GET /vistorias` |
| `listar_despesas_contrato` | Despesas de contratos por período | `GET /despesas` |
| `listar_despesas_imoveis_vagos` | Despesas de imóveis desocupados | `GET /imoveisdespesa` |

As rotas vêm da [especificação oficial no SwaggerHub](https://portal.swaggerhub.com/apis/superlogicaimobi/superlogica-imobiliarias-api/1.0.0) (v1.0.0). **Cobranças, recebimentos, repasses e extratos não fazem parte da API pública** documentada; isso precisa ser confirmado com o suporte da Superlógica (`api.imobiliarias@superlogica.com`).

As datas podem ser informadas em DD/MM/AAAA ou AAAA-MM-DD. O servidor converte para MM/DD/AAAA, que é o formato da API da Superlógica.

### CRM Superlógica (Arbo Imóveis)

| Ferramenta | O que faz | Rota da API |
|---|---|---|
| `buscar_imoveis_crm` | Busca por código, endereço, bairro, cidade, condomínio, quartos, valores ou texto da descrição. Traz a descrição resumida e até 3 fotos | `GET /imoveis` |
| `detalhar_imovel_crm` | Descrição completa, características e **todas as fotos** (URLs, a principal primeiro) | `GET /imoveis/:id` |
| `listar_condominios_crm` / `detalhar_condominio_crm` | Condomínios, com descrição e fotos | `GET /condominios` |
| `listar_tipos_imovel_crm` | Tipos de imóvel | `GET /tiposimovel` |
| `listar_cidades_crm` / `listar_bairros_crm` | Cidades e bairros com contagem de imóveis | `GET /cidades`, `GET /bairros` |
| `detalhar_proprietario_crm` | Contato do proprietário de um imóvel (CPF/RG mascarados) | `GET /proprietarios/:prop_id` |
| `listar_leads_crm` / `detalhar_lead_crm` | Leads com contato, corretor e status | `GET /leads` (API de leads) |

Documentação oficial: [API de imóveis](https://documenter.getpostman.com/view/17050484/UVBzpAZ8) e [API de leads](https://documenter.getpostman.com/view/20302231/Uz5CNeHd). Atendimentos e funil de vendas não estão disponíveis nessas APIs.

**Cruzando ERP e CRM.** O mesmo imóvel costuma existir nos dois sistemas: no ERP com os dados da administração (contrato, inquilino, encargos) e no CRM com a descrição e as fotos. O Claude cruza os dois pelo código: `codigo`, `codigo_origem` ou `ref_id` do CRM com o código/referência do imóvel no ERP, conferindo pelo endereço. Se a imobiliária usa o mesmo código nos dois sistemas, o cruzamento é direto. Vale conferir isso na segunda-feira com os tokens reais.

Por padrão, `buscar_imoveis_crm` traz imóveis **ativos, publicados ou não** no site, porque imóveis já alugados costumam estar despublicados.

### Google Contatos

| Ferramenta | O que faz |
|---|---|
| `buscar_contatos_google` | Busca por nome, telefone, e-mail ou empresa |
| `listar_contatos_google` | Lista a agenda, dos alterados mais recentemente para os mais antigos |
| `detalhar_contato_google` | Todos os dados de um contato |

Usa a [People API](https://developers.google.com/people) com o escopo `contacts.readonly`, que só permite leitura.

Exemplos de perguntas para o Claude:

- "Quais contratos ativos vencem o reajuste em janeiro?"
- "Liste as manutenções em aberto do imóvel 1234."
- "Quanto foi gasto em despesas de imóveis vagos em novembro?"
- "Quais vistorias de saída foram feitas este mês?"
- "Monte um anúncio do imóvel do contrato 456 com a descrição e as fotos do CRM."
- "Qual o telefone do inquilino do contrato 456? Procure na agenda."
- "Quais leads novos chegaram para o corretor Fulano?"

## Proteção de dados (LGPD)

Antes de qualquer resposta chegar ao Claude, venha ela do ERP, do CRM ou dos contatos, o servidor mascara:

- **CPF e CNPJ**, tanto em campos próprios (`st_cpf_pes`, `cpfCnpj`...) quanto no meio de textos livres (observações, descrições). Ex.: `529.982.247-25` vira `***.982.247-**`.
- **RG** e outros documentos.
- **Dados bancários e de pagamento**: agência, conta, dígito, chave PIX, linha digitável, código de barras, cartão. Ex.: conta `987654-3` vira `****-3`.
- **Senhas e tokens** que eventualmente venham na resposta.

Nomes, endereços, telefones e valores continuam visíveis, porque são necessários para o trabalho do dia a dia. A máscara pode ser desligada com `SUPERLOGICA_MASK_SENSITIVE=false`, mas **não é recomendado**.

O servidor **não armazena** nenhum dado do ERP, do CRM ou dos contatos: cada pergunta vai direto à API e a resposta só passa por ele. As fotos não são baixadas, só os links delas chegam ao Claude.

## Pré-requisitos

1. **Node.js 22 ou superior** (versão LTS) ([nodejs.org](https://nodejs.org)).
2. **Claude Desktop** ([claude.ai/download](https://claude.ai/download)).
3. **Tokens da API Superlógica** (`app_token` e `access_token`).
   - Recomendação forte: crie no Superlógica um **usuário dedicado para a integração**, com permissão apenas de consulta. O token herda as permissões do usuário que o gerou.
   - Atenção: desde 01/07/2026 a Superlógica cobra por integrações via API. Confirme com o suporte se uma integração própria entra nessa cobrança.
4. **Tokens do CRM** (opcional): em [crm.arboimoveis.com.br](https://crm.arboimoveis.com.br), vá em **Integrações > Integrações Personalizadas** e crie uma integração do tipo **API Imóveis** e outra do tipo **API Leads**. Cada uma gera um token.
5. **Google Contatos** (opcional): veja [Configurar o Google Contatos](#configurar-o-google-contatos).

## Configurar o Google Contatos

Feito uma única vez, com a conta Google compartilhada:

1. Em [console.cloud.google.com](https://console.cloud.google.com), crie um projeto (ex.: "Claude Contatos").
2. Em **APIs e serviços > Biblioteca**, ative a **People API**.
3. Em **APIs e serviços > Tela de consentimento OAuth**, escolha o tipo **Externo**, preencha nome e e-mail, adicione o escopo `.../auth/contacts.readonly` e coloque a conta compartilhada como **usuário de teste**. Depois clique em **Publicar app** (em "Status de publicação"): enquanto o app estiver em teste, o Google invalida o refresh token a cada 7 dias.
4. Em **APIs e serviços > Credenciais**, crie um **ID do cliente OAuth** do tipo **App para computador**. Anote o *Client ID* e o *Client secret*.
5. No seu computador, dentro da pasta do projeto (depois do `npm run build`):

   ```bash
   # macOS/Linux
   GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=... npm run google:auth
   ```

   ```powershell
   # Windows (PowerShell)
   $env:GOOGLE_CLIENT_ID="..."; $env:GOOGLE_CLIENT_SECRET="..."; npm run google:auth
   ```

   O terminal mostra um endereço. Abra no navegador, entre com a **conta compartilhada** e autorize. O terminal exibe o `GOOGLE_REFRESH_TOKEN`.
6. Coloque `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` e `GOOGLE_REFRESH_TOKEN` na configuração (Claude Desktop ou `.env` da VPS). Trate o refresh token como senha: ele dá leitura a todos os contatos.

Para revogar o acesso a qualquer momento: [myaccount.google.com/permissions](https://myaccount.google.com/permissions) na conta compartilhada.

## Instalação

```bash
git clone https://github.com/danielsdian/superlogica-imobiliarias-mcp.git
cd superlogica-imobiliarias-mcp
npm install
npm run build
npm test        # opcional: roda os testes (usam dados simulados, não acessam a API)
```

Anote o caminho completo do arquivo `dist/index.js`, por exemplo:

- Windows: `C:\Users\voce\superlogica-imobiliarias-mcp\dist\index.js`
- macOS: `/Users/voce/superlogica-imobiliarias-mcp/dist/index.js`

## Configuração no Claude Desktop

1. Abra o Claude Desktop, vá em **Configurações > Desenvolvedor > Editar configuração**. Isso abre o arquivo `claude_desktop_config.json`:
   - Windows: `%APPDATA%\Claude\claude_desktop_config.json`
   - macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
2. Adicione o bloco abaixo (se já houver `mcpServers`, inclua só a entrada `superlogica`):

```json
{
  "mcpServers": {
    "superlogica": {
      "command": "node",
      "args": ["C:\\Users\\voce\\superlogica-imobiliarias-mcp\\dist\\index.js"],
      "env": {
        "SUPERLOGICA_APP_TOKEN": "cole-aqui-o-app-token",
        "SUPERLOGICA_ACCESS_TOKEN": "cole-aqui-o-access-token",
        "ARBO_IMOVEIS_TOKEN": "token-da-integracao-api-imoveis",
        "ARBO_LEADS_TOKEN": "token-da-integracao-api-leads",
        "GOOGLE_CLIENT_ID": "...",
        "GOOGLE_CLIENT_SECRET": "...",
        "GOOGLE_REFRESH_TOKEN": "..."
      }
    }
  }
}
```

No Windows, use barras duplas (`\\`) no caminho. Remova as linhas das fontes que você não for usar.

3. Feche o Claude Desktop **completamente** (inclusive na bandeja do sistema) e abra de novo.
4. Em uma nova conversa, clique no ícone de ferramentas: o servidor `superlogica` deve aparecer com até 24 ferramentas (11 do ERP, 8 de imóveis do CRM, 2 de leads e 3 de contatos, conforme as credenciais configuradas).

> Os tokens ficam salvos em texto no `claude_desktop_config.json` do seu computador. Não compartilhe esse arquivo e nunca coloque tokens em arquivos do repositório. O `.gitignore` já ignora `.env`.

### Variáveis de ambiente

| Variável | Obrigatória | Padrão | Descrição |
|---|---|---|---|
| `SUPERLOGICA_APP_TOKEN` | Para o ERP | | Token da aplicação |
| `SUPERLOGICA_ACCESS_TOKEN` | Para o ERP | | Token de acesso do usuário |
| `ARBO_IMOVEIS_TOKEN` | Para imóveis do CRM | | Token da integração "API Imóveis" |
| `ARBO_LEADS_TOKEN` | Para leads do CRM | | Token da integração "API Leads" |
| `ARBO_IMOVEIS_BASE_URL` | Não | `https://app-integracao.arboimoveis.com/api` | URL da API de imóveis do CRM |
| `ARBO_LEADS_BASE_URL` | Não | `https://8cjlgzfyye.execute-api.sa-east-1.amazonaws.com/production` | URL da API de leads do CRM |
| `GOOGLE_CLIENT_ID` | Para contatos | | Client ID OAuth (App para computador) |
| `GOOGLE_CLIENT_SECRET` | Para contatos | | Client secret OAuth |
| `GOOGLE_REFRESH_TOKEN` | Para contatos | | Gerado com `npm run google:auth` |
| `SUPERLOGICA_BASE_URL` | Não | `https://apps.superlogica.net/imobiliaria/api` | URL da API (só HTTPS) |
| `SUPERLOGICA_TIMEOUT_MS` | Não | `20000` | Tempo máximo de espera por resposta |
| `SUPERLOGICA_MAX_RESPONSE_CHARS` | Não | `60000` | Tamanho máximo da resposta enviada ao Claude; acima disso ela é truncada com aviso |
| `SUPERLOGICA_MASK_SENSITIVE` | Não | `true` | Mascara CPF/CNPJ e dados bancários (vale para todas as fontes) |

É obrigatório configurar pelo menos uma fonte. Uma fonte com variáveis faltando (por exemplo, só o `GOOGLE_CLIENT_ID`) gera erro na inicialização, para não ficar meio configurada sem você perceber.

## Solução de problemas

- **O servidor não aparece no Claude Desktop:** confira o caminho do `dist/index.js`, se rodou `npm run build` e se reiniciou o app. Os logs ficam em `%APPDATA%\Claude\logs\mcp-server-superlogica.log` (Windows) ou `~/Library/Logs/Claude/mcp-server-superlogica.log` (macOS).
- **"Nenhuma fonte de dados configurada":** faltou o bloco `env` na configuração.
- **HTTP 401 no CRM:** confira se o token é da integração certa (API Imóveis para imóveis, API Leads para leads).
- **"O Google recusou o refresh token":** o token foi revogado ou expirou (apps em modo de teste expiram em 7 dias). Publique o app na tela de consentimento e rode `npm run google:auth` de novo.
- **HTTP 401 ou 403:** token inválido, expirado ou usuário sem permissão para aquele módulo.
- **"Resposta truncada":** peça ao Claude para filtrar mais (por status, imóvel, período) ou usar `pagina`/`itensPorPagina`. Esses dois parâmetros não estão na especificação oficial e podem ser ignorados pela API.

## Desenvolvimento

```bash
npm run dev        # roda direto do TypeScript (precisa das variáveis de ambiente)
npm run typecheck
npm test
```

Para testar interativamente, use o [MCP Inspector](https://github.com/modelcontextprotocol/inspector):

```bash
npx @modelcontextprotocol/inspector node dist/index.js
```

Estrutura:

```
src/
  index.ts         entrada stdio (Claude Desktop)
  server.ts        fábrica do servidor MCP, independente de transporte
  http.ts          GET HTTP compartilhado (timeout, erros sem vazar tokens)
  tools.ts         ferramentas do ERP e mapeamento para a API
  client.ts        cliente do ERP, com lista de rotas permitidas
  arbo.ts          clientes do CRM (imóveis e leads)
  arbo-tools.ts    ferramentas do CRM
  google.ts        cliente do Google Contatos (People API)
  google-tools.ts  ferramentas do Google Contatos
  google-auth.ts   assistente para gerar o refresh token (npm run google:auth)
  mask.ts          mascaramento LGPD
  config.ts        leitura e validação das variáveis de ambiente
test/         testes com fetch simulado (nenhuma chamada real à API)
docs/         arquitetura e plano da fase 2 (servidor remoto)
```

## Próximas fases

- **Fase 2:** servidor remoto na VPS (HTTPS, OAuth, Streamable HTTP), para usar no claude.ai e no celular sem instalar nada. Veja [docs/ARQUITETURA.md](docs/ARQUITETURA.md).
  A primeira versão disso já roda em Docker atrás do Traefik da VPS: veja [DOCKER.md](DOCKER.md).
- Novas ferramentas quando a Superlógica confirmar rotas de cobranças, repasses e extratos.
- **Fase 3 (futuro próximo): escrita.** A intenção é permitir também que o Claude grave dados no ERP. Até lá o servidor continua estritamente só de leitura. Os cuidados previstos estão em [docs/ARQUITETURA.md](docs/ARQUITETURA.md#fase-3-planejada-acesso-de-escrita).
