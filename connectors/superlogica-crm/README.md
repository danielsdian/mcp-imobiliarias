# 🏠 Conector MCP: CRM Superlógica (Arbo Imóveis)

Servidor MCP **somente leitura** para o CRM da Superlógica (Arbo Imóveis): imóveis com descrição completa e fotos, condomínios, proprietários e leads.

- **Pacote:** `@mcp-imobiliarias/superlogica-crm`
- **Entrada:** `connectors/superlogica-crm/dist/index.js`
- **Credenciais:** `ARBO_IMOVEIS_TOKEN` e/ou `ARBO_LEADS_TOKEN`

## 🧰 Ferramentas

| Ferramenta | O que faz | Rota da API |
| :---- | :---- | :---- |
| `buscar_imoveis_crm` | Busca por código, endereço, bairro, cidade, condomínio, quartos, valores ou texto. Descrição resumida e até 3 fotos | `GET /imoveis` |
| `detalhar_imovel_crm` | Descrição completa, características e **todas as fotos** (URLs, a principal primeiro) | `GET /imoveis/:id` |
| `listar_condominios_crm` / `detalhar_condominio_crm` | Condomínios, com descrição e fotos | `GET /condominios` |
| `listar_tipos_imovel_crm` | Tipos de imóvel | `GET /tiposimovel` |
| `listar_cidades_crm` / `listar_bairros_crm` | Cidades e bairros com contagem de imóveis | `GET /cidades`, `/bairros` |
| `detalhar_proprietario_crm` | Contato do proprietário de um imóvel (CPF/RG mascarados) | `GET /proprietarios/:prop_id` |
| `listar_leads_crm` / `detalhar_lead_crm` | Leads com contato, corretor e status | `GET /leads` (API de leads) |

Documentação oficial: [API de imóveis](https://documenter.getpostman.com/view/17050484/UVBzpAZ8) e [API de leads](https://documenter.getpostman.com/view/20302231/Uz5CNeHd). As ferramentas de imóveis exigem `ARBO_IMOVEIS_TOKEN` e as de leads, `ARBO_LEADS_TOKEN`. Por padrão, `buscar_imoveis_crm` traz imóveis ativos, **publicados ou não**, porque imóveis alugados costumam estar fora do site.

**Cruzando com o ERP.** O mesmo imóvel costuma existir nos dois sistemas: no ERP com a administração (contrato, inquilino, encargos) e no CRM com a descrição e as fotos. Com os dois conectores ligados, o próprio Claude faz o cruzamento: busca o imóvel no ERP, procura no CRM com `buscar_imoveis_crm` pelo código (`codigo`, `codigo_origem` ou `ref_id`) e confere pelo endereço.

## 🔑 Credenciais

Em [crm.arboimoveis.com.br](https://crm.arboimoveis.com.br), **Integrações > Integrações Personalizadas**, crie uma integração **API Imóveis** e outra **API Leads**. Cada uma gera um token.

| Variável | Padrão | Descrição |
| :---- | :---- | :---- |
| `ARBO_IMOVEIS_TOKEN` | | Token da integração "API Imóveis" |
| `ARBO_LEADS_TOKEN` | | Token da integração "API Leads" |
| `ARBO_IMOVEIS_BASE_URL` | `https://app-integracao.arboimoveis.com/api` | URL da API de imóveis |
| `ARBO_LEADS_BASE_URL` | `https://8cjlgzfyye.execute-api.sa-east-1.amazonaws.com/production` | URL da API de leads |
| `MCP_TIMEOUT_MS` | `20000` | Tempo máximo de espera por resposta |
| `MCP_MAX_RESPONSE_CHARS` | `60000` | Tamanho máximo da resposta; acima disso é truncada com aviso |
| `MCP_MASK_SENSITIVE` | `true` | Mascara CPF/CNPJ e dados bancários |

## 💻 Claude Desktop

```json
{
  "mcpServers": {
    "superlogica-crm": {
      "command": "node",
      "args": ["C:\\Users\\voce\\mcp-imobiliarias\\connectors\\superlogica-crm\\dist\\index.js"],
      "env": {
        "ARBO_IMOVEIS_TOKEN": "...",
        "ARBO_LEADS_TOKEN": "..."
      }
    }
  }
}
```

## 🌐 Servidor remoto

Imagem pronta, para amd64 e arm64: `ghcr.io/danielsdian/mcp-imobiliarias/superlogica-crm:latest`. Exemplo de `compose.yaml` e regras de exposição em [DOCKER.md](../../DOCKER.md).

## 🔒 Segurança

Somente leitura, com máscara LGPD aplicada pelo núcleo compartilhado ([`packages/core`](../../packages/core)) antes de qualquer dado chegar ao Claude. Veja o [caso de segurança](../../ASSURANCE_CASE.md) e a [política de segurança](../../SECURITY.md).

[⬅️ Voltar ao catálogo de conectores](../../README.md)
