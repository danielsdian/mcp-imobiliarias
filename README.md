# Superlógica Imobiliárias MCP

Servidor [MCP (Model Context Protocol)](https://modelcontextprotocol.io) que permite ao Claude **consultar** os dados do ERP Superlógica Imobiliárias: contratos, imóveis, encargos/IPTU, manutenções, vistorias e despesas.

> **Somente leitura.** O servidor não tem nenhum código capaz de criar, alterar ou apagar dados no ERP. O cliente HTTP só implementa `GET` e só chama as rotas listadas em [`src/client.ts`](src/client.ts).

## O que o Claude consegue consultar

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

Exemplos de perguntas para o Claude:

- "Quais contratos ativos vencem o reajuste em janeiro?"
- "Liste as manutenções em aberto do imóvel 1234."
- "Quanto foi gasto em despesas de imóveis vagos em novembro?"
- "Quais vistorias de saída foram feitas este mês?"

## Proteção de dados (LGPD)

Antes de qualquer resposta chegar ao Claude, o servidor mascara:

- **CPF e CNPJ**, tanto em campos próprios (`st_cpf_pes`, `cpfCnpj`...) quanto no meio de textos livres (observações, descrições). Ex.: `529.982.247-25` vira `***.982.247-**`.
- **RG** e outros documentos.
- **Dados bancários e de pagamento**: agência, conta, dígito, chave PIX, linha digitável, código de barras, cartão. Ex.: conta `987654-3` vira `****-3`.
- **Senhas e tokens** que eventualmente venham na resposta.

Nomes, endereços, telefones e valores continuam visíveis, porque são necessários para o trabalho do dia a dia. A máscara pode ser desligada com `SUPERLOGICA_MASK_SENSITIVE=false`, mas **não é recomendado**.

O servidor **não armazena** nenhum dado do ERP: cada pergunta vai direto à API e a resposta só passa por ele.

## Pré-requisitos

1. **Node.js 22 ou superior** (versão LTS) ([nodejs.org](https://nodejs.org)).
2. **Claude Desktop** ([claude.ai/download](https://claude.ai/download)).
3. **Tokens da API Superlógica** (`app_token` e `access_token`).
   - Recomendação forte: crie no Superlógica um **usuário dedicado para a integração**, com permissão apenas de consulta. O token herda as permissões do usuário que o gerou.
   - Atenção: desde 01/07/2026 a Superlógica cobra por integrações via API. Confirme com o suporte se uma integração própria entra nessa cobrança.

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
        "SUPERLOGICA_ACCESS_TOKEN": "cole-aqui-o-access-token"
      }
    }
  }
}
```

No Windows, use barras duplas (`\\`) no caminho.

3. Feche o Claude Desktop **completamente** (inclusive na bandeja do sistema) e abra de novo.
4. Em uma nova conversa, clique no ícone de ferramentas: o servidor `superlogica` deve aparecer com 11 ferramentas.

> Os tokens ficam salvos em texto no `claude_desktop_config.json` do seu computador. Não compartilhe esse arquivo e nunca coloque tokens em arquivos do repositório. O `.gitignore` já ignora `.env`.

### Variáveis de ambiente

| Variável | Obrigatória | Padrão | Descrição |
|---|---|---|---|
| `SUPERLOGICA_APP_TOKEN` | Sim | | Token da aplicação |
| `SUPERLOGICA_ACCESS_TOKEN` | Sim | | Token de acesso do usuário |
| `SUPERLOGICA_BASE_URL` | Não | `https://apps.superlogica.net/imobiliaria/api` | URL da API (só HTTPS) |
| `SUPERLOGICA_TIMEOUT_MS` | Não | `20000` | Tempo máximo de espera por resposta |
| `SUPERLOGICA_MAX_RESPONSE_CHARS` | Não | `60000` | Tamanho máximo da resposta enviada ao Claude; acima disso ela é truncada com aviso |
| `SUPERLOGICA_MASK_SENSITIVE` | Não | `true` | Mascara CPF/CNPJ e dados bancários |

## Solução de problemas

- **O servidor não aparece no Claude Desktop:** confira o caminho do `dist/index.js`, se rodou `npm run build` e se reiniciou o app. Os logs ficam em `%APPDATA%\Claude\logs\mcp-server-superlogica.log` (Windows) ou `~/Library/Logs/Claude/mcp-server-superlogica.log` (macOS).
- **"Variáveis de ambiente obrigatórias ausentes":** faltou o bloco `env` na configuração.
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
  index.ts    entrada stdio (Claude Desktop)
  server.ts   fábrica do servidor MCP, independente de transporte
  tools.ts    definição das ferramentas e mapeamento para a API
  client.ts   cliente HTTP somente GET, com lista de rotas permitidas
  mask.ts     mascaramento LGPD
  config.ts   leitura e validação das variáveis de ambiente
test/         testes com fetch simulado (nenhuma chamada real à API)
docs/         arquitetura e plano da fase 2 (servidor remoto)
```

## Próximas fases

- **Fase 2:** servidor remoto na VPS (HTTPS, OAuth, Streamable HTTP), para usar no claude.ai e no celular sem instalar nada. Veja [docs/ARQUITETURA.md](docs/ARQUITETURA.md).
  A primeira versão disso já roda em Docker atrás do Traefik da VPS: veja [DOCKER.md](DOCKER.md).
- Novas ferramentas quando a Superlógica confirmar rotas de cobranças, repasses e extratos.
- **Fase 3 (futuro próximo): escrita.** A intenção é permitir também que o Claude grave dados no ERP. Até lá o servidor continua estritamente só de leitura. Os cuidados previstos estão em [docs/ARQUITETURA.md](docs/ARQUITETURA.md#fase-3-planejada-acesso-de-escrita).
