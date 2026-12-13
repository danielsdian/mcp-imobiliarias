# 🏢 Conector MCP: ERP Superlógica Imobiliárias

Servidor MCP **somente leitura** para o ERP da Superlógica Imobiliárias (administração de locação): contratos, imóveis administrados, encargos e IPTU, manutenções, vistorias e despesas.

- **Pacote:** `@mcp-imobiliarias/superlogica-erp`
- **Entrada:** `connectors/superlogica-erp/dist/index.js`
- **Credenciais:** `SUPERLOGICA_APP_TOKEN`, `SUPERLOGICA_ACCESS_TOKEN`

## 🧰 Ferramentas

| Ferramenta | O que faz | Rota da API |
| :---- | :---- | :---- |
| `listar_contratos` | Contratos por status, imóvel, inquilino ou proprietário | `GET /contratos` |
| `historico_contrato` | Histórico de um contrato | `GET /contratos/historico` |
| `listar_imoveis` | Imóveis, com busca textual e filtro de status | `GET /imoveis` |
| `listar_cidades` / `listar_bairros` | Cidades e bairros com imóveis | `GET /imoveis/cidades`, `/imoveis/bairros` |
| `listar_encargos_imovel` | Encargos (IPTU, condomínio etc.) de um imóvel | `GET /imoveis/encargos` |
| `listar_lancamentos_iptu` | Lançamentos de IPTU | `GET /imoveis/lancamentosiptu` |
| `listar_manutencoes` | Chamados de manutenção | `GET /manutencoes` |
| `listar_vistorias` | Vistorias de entrada, saída ou periódicas | `GET /vistorias` |
| `listar_despesas_contrato` | Despesas de contratos por período | `GET /despesas` |
| `listar_despesas_imoveis_vagos` | Despesas de imóveis desocupados | `GET /imoveisdespesa` |

Rotas da [especificação oficial no SwaggerHub](https://portal.swaggerhub.com/apis/superlogicaimobi/superlogica-imobiliarias-api/1.0.0) (v1.0.0). Datas podem ser informadas em DD/MM/AAAA ou AAAA-MM-DD; o servidor converte para MM/DD/AAAA, o formato da API. Cobranças, repasses e extratos ficam em outra API (Financeiro) e ainda não estão aqui.

## 🔑 Credenciais

Gere o `app_token` e o `access_token` no Superlógica. Crie um **usuário dedicado, só de consulta**: o token herda as permissões de quem o gerou. A Superlógica cobra por integrações via API desde 01/07/2026; confirme com o suporte se a sua integração entra nessa cobrança.

| Variável | Padrão | Descrição |
| :---- | :---- | :---- |
| `SUPERLOGICA_APP_TOKEN` | | Token da aplicação |
| `SUPERLOGICA_ACCESS_TOKEN` | | Token de acesso do usuário |
| `SUPERLOGICA_BASE_URL` | `https://apps.superlogica.net/imobiliaria/api` | URL da API (só HTTPS) |
| `MCP_TIMEOUT_MS` | `20000` | Tempo máximo de espera por resposta |
| `MCP_MAX_RESPONSE_CHARS` | `60000` | Tamanho máximo da resposta; acima disso é truncada com aviso |
| `MCP_MASK_SENSITIVE` | `true` | Mascara CPF/CNPJ e dados bancários |

Os nomes antigos `SUPERLOGICA_TIMEOUT_MS`, `SUPERLOGICA_MAX_RESPONSE_CHARS` e `SUPERLOGICA_MASK_SENSITIVE` continuam aceitos.

## 💻 Claude Desktop

```json
{
  "mcpServers": {
    "superlogica-erp": {
      "command": "node",
      "args": ["C:\\Users\\voce\\mcp-imobiliarias\\connectors\\superlogica-erp\\dist\\index.js"],
      "env": {
        "SUPERLOGICA_APP_TOKEN": "...",
        "SUPERLOGICA_ACCESS_TOKEN": "..."
      }
    }
  }
}
```

## 🌐 Servidor remoto

Imagem pronta, para amd64 e arm64: `ghcr.io/danielsdian/mcp-imobiliarias/superlogica-erp:latest`. Exemplo de `compose.yaml` e regras de exposição em [DOCKER.md](../../DOCKER.md).

## 🔒 Segurança

Somente leitura, com máscara LGPD aplicada pelo núcleo compartilhado ([`packages/core`](../../packages/core)) antes de qualquer dado chegar ao Claude. Veja o [caso de segurança](../../ASSURANCE_CASE.md) e a [política de segurança](../../SECURITY.md).

[⬅️ Voltar ao catálogo de conectores](../../README.md)
