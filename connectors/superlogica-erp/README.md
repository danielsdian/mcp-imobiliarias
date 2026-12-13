# 🏢 Conector MCP: ERP Superlógica Imobiliárias

Servidor MCP **somente leitura** para o ERP da Superlógica Imobiliárias (administração de locação): contratos, imóveis administrados, encargos e IPTU, manutenções, vistorias, despesas, cobranças e o cadastro de pessoas (proprietários, inquilinos, fiadores e corretores), mais o **financeiro** (inadimplência, extrato e saldo do caixa, contas bancárias) pela API Financeiro da Superlógica, com os mesmos tokens.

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
| `listar_manutencoes` | Chamados de manutenção, com colunas principais por padrão (filtrados e paginados pelo conector, 20 por página) | `GET /manutencoes` |
| `detalhar_manutencao` | Histórico, fornecedores ou orçamentos das manutenções (filtrados pelo ID no conector) | `GET /manutencoes/historico`, `/fornecedores`, `/orcamentos` |
| `listar_vistorias` | Vistorias de entrada, saída ou periódicas | `GET /vistorias` |
| `detalhar_vistoria` | Histórico ou modelos das vistorias | `GET /vistorias/historico`, `/modelos` |
| `listar_despesas_contrato` | Despesas de contratos por período | `GET /despesas` |
| `listar_despesas_imoveis_vagos` | Despesas de imóveis desocupados | `GET /imoveisdespesa` |
| `listar_despesas_imoveis_vagos_detalhado` | Listagem detalhada das mesmas despesas | `GET /imoveisdespesa/listar` |
| `listar_cobrancas` | Cobranças de aluguel por status, período, contrato ou cliente | `GET /cobrancas` |
| `listar_repasses` | Lançamentos de repasse aos proprietários: o que falta repassar (`apenasNaoRepassados`), por status, imóvel, contrato ou lançamento | `GET /imoveisdespesa` |

### Pessoas

Rotas de cadastro que não estão no SwaggerHub, mas usam os mesmos tokens. Todas aceitam `id` (o `id_pessoa_pes` que aparece nos contratos), `pesquisa` (texto livre) e paginação. Cada cadastro completo tem cerca de 7 KB, então por padrão vêm só as colunas principais (ID, nome, telefones, e-mail, CPF/CNPJ mascarado, cidade e estado); peça `completo: true` para ver tudo de poucos cadastros. CPF/CNPJ (inclusive do cônjuge), RG e dados bancários vêm mascarados; nome, telefone, celular, e-mail e endereço ficam visíveis para o Claude poder contatar e cruzar com o WhatsApp.

| Ferramenta | O que faz | Rota da API |
| :---- | :---- | :---- |
| `listar_pessoas` | Todos os cadastros | `GET /pessoas` |
| `listar_proprietarios` | Proprietários e beneficiários | `GET /proprietarios` |
| `listar_inquilinos` | Inquilinos (locatários) | `GET /locatarios` |
| `listar_fiadores` | Fiadores | `GET /fiadores` |
| `listar_corretores` | Corretores | `GET /corretores` |

### Financeiro (API Financeiro, `https://api.superlogica.net/v2/financeiro`)

| Ferramenta | O que faz | Rota da API |
| :---- | :---- | :---- |
| `listar_inadimplencia` | Devedores em atraso, cada um com as cobranças vencidas (valor, multa, juros, segunda via) | `GET /inadimplencia` |
| `consultar_extrato_caixa` | Lançamentos do caixa num período (obrigatório), créditos e/ou débitos, por conta. Paginado pelo conector | `GET /caixa` |
| `consultar_saldo_caixa` | Saldo atual, geral ou de uma conta | `GET /caixa/saldo` |
| `listar_contas_bancarias` | Contas bancárias e de caixa, com os IDs usados nos filtros (agência e conta mascaradas) | `GET /contabancos` |

Rotas da [especificação oficial no SwaggerHub](https://portal.swaggerhub.com/apis/superlogicaimobi/superlogica-imobiliarias-api/1.0.0) (v1.0.0) e da API Financeiro, conferidas com a API real (as de pessoas, os detalhes de manutenções e vistorias e a listagem detalhada ainda precisam dessa conferência: a spec não documenta os filtros delas). Datas podem ser informadas em DD/MM/AAAA ou AAAA-MM-DD; o conector converte para MM/DD/AAAA, o único formato que a API aceita.

### Dicas de uso

- **Repasses:** `id_repasse_rep` preenchido indica item já repassado; `fl_status_imod` 0 é pendente e 2 é faturado. Os filtros foram conferidos com a API real, menos o período (`dataInicio`/`dataFim`), cujo efeito ainda não foi confirmado. Os nomes de proprietários de crédito e débito e o documento do pagador vêm ocultos; use o ID com `listar_proprietarios`.
- **Código do imóvel:** o código usado na imobiliária (ex.: `AP0038`) é o campo `st_identificador_imo`. Para achar um imóvel pelo código, use `listar_imoveis` com `pesquisa`.
- **Respostas grandes:** cada contrato tem mais de 160 campos. Por padrão, `listar_contratos` não traz os dados embutidos de proprietários, inquilinos e imóveis (peça com `incluirProprietarios`, `incluirInquilinos` ou `incluirImoveis`), e cabem cerca de 10 contratos por resposta. O conector também remove campos vazios e envia JSON compacto.
- **Extrato do caixa:** a API devolve o período inteiro de uma vez (um mês pode ter mais de 500 lançamentos), então o conector pagina a resposta (`pagina`, `itensPorPagina`, padrão 100).

## 🔑 Credenciais

Gere o `app_token` e o `access_token` no Superlógica. Crie um **usuário dedicado, só de consulta**: o token herda as permissões de quem o gerou. A Superlógica cobra por integrações via API desde 01/07/2026; confirme com o suporte se a sua integração entra nessa cobrança.

| Variável | Padrão | Descrição |
| :---- | :---- | :---- |
| `SUPERLOGICA_APP_TOKEN` | | Token da aplicação |
| `SUPERLOGICA_ACCESS_TOKEN` | | Token de acesso do usuário |
| `SUPERLOGICA_BASE_URL` | `https://apps.superlogica.net/imobiliaria/api` | URL da API Imobiliárias (só HTTPS) |
| `SUPERLOGICA_FINANCEIRO_BASE_URL` | `https://api.superlogica.net/v2/financeiro` | URL da API Financeiro (só HTTPS) |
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

Imagem pronta, para amd64 e arm64: `ghcr.io/danielsdian/mcp-imobiliarias/superlogica-erp:<versão>` (ou `latest`, a última release). Mudanças por versão no [CHANGELOG do conector](CHANGELOG.md). Exemplo de `compose.yaml` e regras de exposição em [DOCKER.md](../../DOCKER.md).

## 🔒 Segurança

Somente leitura, com máscara LGPD aplicada pelo núcleo compartilhado ([`packages/core`](../../packages/core)) antes de qualquer dado chegar ao Claude. Veja o [caso de segurança](../../ASSURANCE_CASE.md) e a [política de segurança](../../SECURITY.md).

[⬅️ Voltar ao catálogo de conectores](../../README.md)
