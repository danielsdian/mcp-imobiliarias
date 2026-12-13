# 🏢 Conector MCP: ERP Superlógica Imobiliárias

Servidor MCP **somente leitura** para o ERP da Superlógica Imobiliárias (administração de locação): contratos, imóveis administrados, encargos e IPTU, manutenções, vistorias, despesas, cobranças e o cadastro de pessoas (proprietários, inquilinos, fiadores e corretores), mais o **financeiro** (inadimplência, cobranças, contas a pagar, extrato e saldo do caixa, contas bancárias, plano de contas, fornecedores, clientes e notas fiscais) pela API Financeiro da Superlógica, com os mesmos tokens. O conector também calcula o **DRE** e o **fluxo de caixa** de um período, que a API não entrega prontos.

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
| `listar_cobrancas_financeiro` | Cobranças do financeiro por status, período (vencimento ou crédito), cliente ou conta, com colunas principais | `GET /cobranca` |
| `listar_contas_a_pagar` | Contas a pagar por status e período, com fornecedor, valor, histórico e forma de pagamento | `GET /despesas` |
| `listar_plano_de_contas` | Planos de contas e, com `id`, as categorias de receita e despesa de um plano | `GET /planocontas` |
| `listar_centros_custo` | Centros de custo | `GET /centrocustos` |
| `listar_fornecedores` | Fornecedores, com CNPJ, RG, conta, agência e Pix mascarados | `GET /fornecedores` |
| `listar_clientes_financeiro` | Clientes do financeiro (quem recebe cobrança), com CPF/CNPJ e RG mascarados | `GET /clientes` |
| `listar_clientes_inadimplentes` | Inadimplentes numa data (`posicaoEm`), com as cobranças em aberto | `GET /clientes/inadimplencia` |
| `listar_clientes_adimplentes` | Clientes em dia numa data | `GET /clientes/adimplentes` |
| `listar_receitas_avulsas` | Receitas eventuais (composições), inclusive as que ainda não entraram em cobrança | `GET /composicao` |
| `listar_notas_fiscais` | Notas fiscais de serviço por período e cliente, sem o XML | `GET /notafiscal` |
| `listar_formas_pagamento` | Tabela para traduzir o `id_forma_pag` | `GET /formasdepagamento` |

### Relatórios calculados pelo conector

O relatório DRE da Superlógica (111A) volta vazio pela API, então estas ferramentas buscam os lançamentos e fazem as contas no conector. Fazem várias chamadas GET seguidas (uma por mês no caixa) e devolvem só os totais, sem nomes nem documentos. Período máximo: 366 dias.

| Ferramenta | O que faz | Rotas da API |
| :---- | :---- | :---- |
| `calcular_dre` | Receitas e despesas por conta do plano de contas (no nível pedido, padrão 2), totais, resultado e margem. Regime `caixa` (padrão: o que foi liquidado no extrato) ou `competencia` (cobranças pela data de competência e contas a pagar pelo vencimento) | `GET /caixa`, `/cobranca`, `/despesas`, `/planocontas` |
| `calcular_fluxo_caixa` | Entradas, saídas, transferências e líquido por mês, semana ou dia, com saldo inicial e saldo final de cada período, e o total por conta bancária. Lançamentos não liquidados vêm à parte | `GET /caixa` |

Como as contas são feitas:

- **Fluxo de caixa:** o saldo inicial é a linha "Saldo anterior" do extrato (`fl_status_mov = -1`). Só entram lançamentos liquidados (`fl_status_mov = 1`), pela data de liquidação. Transferências (`fl_transferencia_trans = 1`) ficam numa coluna própria: no consolidado elas se anulam, e por conta mostram o dinheiro que mudou de conta.
- **DRE no regime de caixa:** lançamentos liquidados do extrato, sem transferências. Cada um vai para a conta do plano indicada nas apropriações (`comApropriacoes=1`); o que não tiver categoria vai para "Sem categoria" (entradas e saídas separadas). Uma conta é receita ou despesa pelo sinal do total.
- **DRE no regime de competência:** receitas pelo valor emitido (`vl_emitido_recb`, sem multa e juros) das cobranças pendentes e liquidadas cuja `dt_competencia_recb` cai no período. A API filtra cobranças pelo vencimento, então a busca vai até dois meses depois do fim. Despesas pelas contas a pagar pendentes e liquidadas com vencimento no período.
- **Plano de contas:** sem `idPlano`, o conector lê todos os planos (até 5) e usa o que mais casa com os códigos encontrados nos lançamentos.
- **Dinheiro de terceiros:** o caixa de uma imobiliária inclui o aluguel recebido e repassado aos proprietários. O resultado só reflete a receita própria se o plano de contas separar essas contas; confira as linhas de repasse.

**A validar com dados reais.** O formato das apropriações não está documentado. O conector procura `st_conta_cont` com um valor (`vl_*`) em qualquer lista ou objeto dentro do lançamento, e o próprio `st_conta_cont` do lançamento. Se nada casar, o DRE mostra só "Sem categoria" e `diagnostico.camposDeUmLancamentoSemCategoria` lista os nomes dos campos (nunca os valores) para ajustar o leitor. Também falta confirmar se `/despesas` e `/cobranca` aceitam `comApropriacoes` e `exibirComposicaoDosBoletos` com categorias e se o `/caixa` filtra pela data de liquidação.

As rotas `/despesas`, `/planocontas` e `/formasdepagamento` não estão na documentação pública, mas respondem com os mesmos tokens. Cobranças, contas a pagar, fornecedores, clientes, composições e notas fiscais trazem as colunas principais por padrão (uma cobrança completa tem 182 campos e cerca de 6,5 KB); `completo: true` traz o resto. Tokens, cartão e Pix das cobranças e o XML das notas fiscais são removidos sempre. Telefone e e-mail dos clientes e fornecedores ficam visíveis, como nas pessoas do ERP.

Rotas da [especificação oficial no SwaggerHub](https://portal.swaggerhub.com/apis/superlogicaimobi/superlogica-imobiliarias-api/1.0.0) (v1.0.0) e da API Financeiro, conferidas com a API real (as de pessoas, os detalhes de manutenções e vistorias e a listagem detalhada ainda precisam dessa conferência: a spec não documenta os filtros delas). Datas podem ser informadas em DD/MM/AAAA ou AAAA-MM-DD; o conector converte para MM/DD/AAAA, o único formato que a API aceita.

### Dicas de uso

- **Repasses:** `id_repasse_rep` preenchido indica item já repassado; `fl_status_imod` 0 é pendente e 2 é faturado. Os filtros foram conferidos com a API real, menos o período (`dataInicio`/`dataFim`), cujo efeito ainda não foi confirmado. Os nomes de proprietários de crédito e débito e o documento do pagador vêm ocultos; use o ID com `listar_proprietarios`.
- **Código do imóvel:** o código usado na imobiliária (ex.: `AP0038`) é o campo `st_identificador_imo`. Para achar um imóvel pelo código, use `listar_imoveis` com `pesquisa`.
- **Respostas grandes:** cada contrato tem mais de 160 campos. Por padrão, `listar_contratos` não traz os dados embutidos de proprietários, inquilinos e imóveis (peça com `incluirProprietarios`, `incluirInquilinos` ou `incluirImoveis`), e cabem cerca de 10 contratos por resposta. O conector também remove campos vazios e envia JSON compacto.
- **Extrato do caixa:** a API devolve o período inteiro de uma vez (um mês pode ter mais de 500 lançamentos), então o conector pagina a resposta (`pagina`, `itensPorPagina`, padrão 100).
- **Despesas da imobiliária:** prefira `listar_contas_a_pagar`, que a API pagina. O extrato do caixa filtrado por categoria (`contasCategorias`) ignora a paginação e passa de 700 KB num mês.
- **DRE e fluxo de caixa:** use `calcular_dre` e `calcular_fluxo_caixa` (veja acima); o relatório 111A da Superlógica volta vazio pela API.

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
