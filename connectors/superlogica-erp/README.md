# 🏢 Conector MCP: ERP Superlógica Imobiliárias

Servidor MCP **somente leitura por padrão** (com [escrita opcional e desligada](#-escrita-opcional-desligada-por-padrão)) para o ERP da Superlógica Imobiliárias (administração de locação): contratos, imóveis administrados, encargos e IPTU, manutenções, vistorias, despesas, cobranças e o cadastro de pessoas (proprietários, inquilinos, fiadores e corretores), mais o **financeiro** (inadimplência, cobranças, contas a pagar, extrato e saldo do caixa, contas bancárias, plano de contas, fornecedores, clientes e notas fiscais) pela API Financeiro da Superlógica, com os mesmos tokens. O conector também calcula o **DRE** e o **fluxo de caixa** de um período, que a API não entrega prontos.

- **Pacote:** `@mcp-imobiliarias/superlogica-erp`
- **Entrada:** `connectors/superlogica-erp/dist/index.js`
- **Credenciais:** `SUPERLOGICA_APP_TOKEN`, `SUPERLOGICA_ACCESS_TOKEN`

## 🧰 Ferramentas

| Ferramenta | O que faz | Rota da API |
| :---- | :---- | :---- |
| `listar_contratos` | Contratos por status, imóvel, inquilino ou proprietário | `GET /contratos` |
| `listar_historico_contrato` | Histórico de um contrato | `GET /contratos/historico` |
| `listar_imoveis` | Imóveis, com busca textual e filtro de status | `GET /imoveis` |
| `listar_cidades_bairros` | Cidades ou bairros com imóveis (`tipo`) | `GET /imoveis/cidades`, `/imoveis/bairros` |
| `listar_encargos_imovel` | Encargos (IPTU, condomínio etc.) de um imóvel | `GET /imoveis/encargos` |
| `listar_lancamentos_iptu` | Lançamentos de IPTU | `GET /imoveis/lancamentosiptu` |
| `listar_manutencoes` | Chamados de manutenção, com colunas principais por padrão (filtrados e paginados pelo conector, 20 por página) | `GET /manutencoes` |
| `detalhar_manutencao` | Histórico, fornecedores ou orçamentos das manutenções (filtrados pelo ID no conector) | `GET /manutencoes/historico`, `/fornecedores`, `/orcamentos` |
| `listar_vistorias` | Vistorias de entrada, saída ou periódicas (com `idImovel`, filtradas e paginadas pelo conector, 20 por página) | `GET /vistorias` |
| `detalhar_vistoria` | Histórico ou modelos das vistorias | `GET /vistorias/historico`, `/modelos` |
| `listar_despesas_contrato` | Despesas de contratos por período | `GET /despesas` |
| `listar_despesas_imoveis_vagos` | Despesas de imóveis desocupados; `detalhado: true` usa a listagem com mais campos | `GET /imoveisdespesa`, `/imoveisdespesa/listar` |
| `listar_cobrancas` | Cobranças de aluguel por status, período, contrato ou cliente | `GET /cobrancas` |
| `listar_repasses` | Lançamentos de repasse aos proprietários: o que falta repassar (`apenasNaoRepassados`), por status, imóvel, contrato ou lançamento | `GET /imoveisdespesa` |

### Resumos

Juntam várias consultas numa resposta só, para as perguntas do dia a dia. Cada parte é consultada à parte: se uma falhar, o resumo mostra o erro dela e traz o resto.

| Ferramenta | O que faz | Rotas da API |
| :---- | :---- | :---- |
| `consultar_situacao_imovel` | Pelo código (ex.: `AP0038`) ou ID: imóvel e proprietários, contrato ativo com inquilinos, cobranças pendentes do contrato, repasses não feitos, as 5 manutenções mais recentes e a última vistoria | `GET /imoveis`, `/contratos`, `/cobrancas`, `/imoveisdespesa`, `/manutencoes`, `/vistorias` |
| `consultar_situacao_pessoa` | Pelo nome, CPF/CNPJ ou ID: contatos, contratos como inquilino e como proprietário, imóveis, cobranças pendentes e repasses não feitos. Se o nome achar várias pessoas, lista as candidatas | `GET /pessoas`, `/contratos`, `/imoveis`, `/cobrancas`, `/imoveisdespesa` |

- **Manutenções:** o significado de `fl_situacao_man` não está documentado. Na API real, `6` é o código da grande maioria e parece ser "concluída", então o resumo traz as mais recentes (sem as desativadas) e, à parte, as **provavelmente em aberto** (situação diferente de 6), com essa ressalva na resposta.
- **Links do ERP:** imóvel, contrato e pessoa vêm com `link_erp`, a tela correspondente no Superlógica. O link só abre para quem está logado. O conector monta o link sem chamar a API.
- **CPF/CNPJ:** o documento informado em `consultar_situacao_pessoa` só serve para a busca e nunca volta na resposta.

**Documentos (contrato para impressão, laudo, recibo):** ficaram de fora depois do teste com a API real. `GET /contratos/imprimir?ID_CONTRATO_CON=` devolve só um link que exige login e registra uma impressão no ERP, então não é uma leitura pura; o `link_erp` do contrato cumpre o mesmo papel. `/vistorias/gerarpdflaudo` devolve o catálogo de relatórios, não o laudo, e `/despesas/recibo` não gera recibo com nenhum parâmetro testado.

### Pessoas

Rotas de cadastro que não estão no SwaggerHub, mas usam os mesmos tokens, reunidas numa ferramenta só. Aceita `papel`, `id` (o `id_pessoa_pes` que aparece nos contratos), `pesquisa` (texto livre) e paginação. Cada cadastro completo tem cerca de 7 KB, então por padrão vêm só as colunas principais (ID, `id_sacado_sac` do financeiro, nome, telefones, e-mail, CPF/CNPJ mascarado, cidade e estado); peça `completo: true` para ver tudo de poucos cadastros. CPF/CNPJ (inclusive do cônjuge), RG e dados bancários vêm mascarados; nome, telefone, celular, e-mail e endereço ficam visíveis para o Claude poder contatar e cruzar com o WhatsApp.

| Ferramenta | O que faz | Rota da API |
| :---- | :---- | :---- |
| `listar_pessoas` | Todos os cadastros, ou só um `papel`: proprietários (e beneficiários), inquilinos (locatários), fiadores ou corretores | `GET /pessoas`, `/proprietarios`, `/locatarios`, `/fiadores`, `/corretores` |

### Financeiro (API Financeiro, `https://api.superlogica.net/v2/financeiro`)

| Ferramenta | O que faz | Rota da API |
| :---- | :---- | :---- |
| `listar_inadimplencia` | Devedores em atraso, cada um com as cobranças vencidas (valor, multa, juros, segunda via), paginados (padrão: página 1 com 50) | `GET /inadimplencia` |
| `consultar_extrato_caixa` | Lançamentos do caixa num período (obrigatório), créditos e/ou débitos, por conta. Paginado pelo conector | `GET /caixa` |
| `consultar_saldo_caixa` | Saldo atual, geral ou de uma conta | `GET /caixa/saldo` |
| `listar_contas_bancarias` | Contas bancárias e de caixa, com os IDs usados nos filtros (agência e conta mascaradas) | `GET /contabancos` |
| `listar_cobrancas_financeiro` | Cobranças do financeiro por status, período (vencimento ou crédito), cliente ou conta, com colunas principais | `GET /cobranca` |
| `listar_contas_a_pagar` | Contas a pagar por status e período, com fornecedor, valor, histórico e forma de pagamento | `GET /despesas` |
| `listar_plano_de_contas` | Planos de contas e, com `id`, as categorias de receita e despesa de um plano | `GET /planocontas` |
| `listar_centros_custo` | Centros de custo | `GET /centrocustos` |
| `listar_fornecedores` | Fornecedores, com CNPJ, RG, conta, agência e Pix mascarados | `GET /fornecedores` |
| `listar_clientes_financeiro` | Clientes do financeiro (quem recebe cobrança), com CPF/CNPJ e RG mascarados | `GET /clientes` |
| `listar_clientes_por_situacao` | Inadimplentes (com as cobranças em aberto) ou em dia numa data (`posicaoEm`) | `GET /clientes/inadimplencia`, `/clientes/adimplentes` |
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
- **DRE no regime de competência:** receitas pelo valor emitido (`vl_emitido_recb`, sem multa e juros) das cobranças pendentes e liquidadas cuja `dt_competencia_recb` cai no período. A API filtra cobranças pelo vencimento, então a busca vai até dois meses depois do fim. Despesas por todas as contas a pagar (`flstatus=0`) com vencimento no período.
- **Plano de contas:** sem `idPlano`, o conector lê todos os planos (até 5) e usa o que mais casa com os códigos encontrados nos lançamentos.
- **Dinheiro de terceiros:** o caixa de uma imobiliária inclui o aluguel recebido e repassado aos proprietários. O resultado só reflete a receita própria se o plano de contas separar essas contas; confira as linhas de repasse.

**A validar com dados reais.** O formato das apropriações não está documentado. O conector procura `st_conta_cont` com um valor (`vl_*`) em qualquer lista ou objeto dentro do lançamento, e o próprio `st_conta_cont` do lançamento. Se nada casar, o DRE mostra só "Sem categoria" e `diagnostico.camposDeUmLancamentoSemCategoria` lista os nomes dos campos (nunca os valores) para ajustar o leitor. Também falta confirmar se `/despesas` e `/cobranca` aceitam `comApropriacoes` e `exibirComposicaoDosBoletos` com categorias e se o `/caixa` filtra pela data de liquidação.

As rotas `/despesas`, `/planocontas` e `/formasdepagamento` não estão na documentação pública, mas respondem com os mesmos tokens. Cobranças, contas a pagar, fornecedores, clientes, composições e notas fiscais trazem as colunas principais por padrão (uma cobrança completa tem 182 campos e cerca de 6,5 KB); `completo: true` traz o resto. Tokens, cartão e Pix das cobranças e o XML das notas fiscais são removidos sempre. Telefone e e-mail dos clientes e fornecedores ficam visíveis de propósito, como nas pessoas do ERP: é por eles que o Claude cruza o ERP com o WhatsApp e os contatos. O "nosso número" do boleto é mascarado como dado de pagamento.

Conferido com a API real: sem `pagina`, a API Financeiro ignora `itensPorPagina` e devolve a lista inteira, então o conector envia sempre a página (padrão: 1, com 50 itens). Em `listar_contas_a_pagar`, o filtro de status vai como `flstatus` (a API ignora `status`), e em `listar_cobrancas_financeiro` os status aceitos são pendentes, liquidadas e canceladas. Datas com o mês antes do dia (ex.: 11/30/2026) são recusadas antes de chegar à API, que responderia com erro.

Pela coleção Postman da Superlógica (API Assinaturas), ainda sem conferência com a API real: em `/clientes`, `pesquisa` busca pelo CPF/CNPJ (para achar um cliente pelo nome, `listar_pessoas` traz o `id_sacado_sac`); em `/fornecedores`, `pesquisa` usa o formato `campo:valor` (ex.: `nome:Silva`); `/cobranca` sem período usa os vencimentos do mês atual; e `/notafiscal` filtra o status por número, então `listar_notas_fiscais` troca `emitidas` por `0` e `canceladas` por `-1` (outro texto vai como veio).

Rotas da [especificação oficial no SwaggerHub](https://portal.swaggerhub.com/apis/superlogicaimobi/superlogica-imobiliarias-api/1.0.0) (v1.0.0) e da API Financeiro, conferidas com a API real (as de pessoas, os detalhes de manutenções e vistorias e a listagem detalhada ainda precisam dessa conferência: a spec não documenta os filtros delas). Datas podem ser informadas em DD/MM/AAAA ou AAAA-MM-DD; o conector converte para MM/DD/AAAA, o único formato que a API aceita. Na escrita, valores com vírgula (`1.850,00`) vão com ponto (`1850.00`), o padrão da API. Para não disparar a proteção contra rajadas da Superlógica, o conector faz no máximo 4 chamadas ao mesmo tempo, com 250 ms entre elas, e repete até duas vezes uma leitura barrada com HTTP 429 ou 403 do Cloudflare.

### Dicas de uso

- **Repasses:** `id_repasse_rep` preenchido indica item já repassado; `fl_status_imod` 0 é pendente e 2 é faturado. Os filtros foram conferidos com a API real, menos o período (`dataInicio`/`dataFim`), cujo efeito ainda não foi confirmado. Os nomes de proprietários de crédito e débito e o documento do pagador vêm ocultos; use o ID com `listar_pessoas`.
- **Código do imóvel:** o código usado na imobiliária (ex.: `AP0038`) é o campo `st_identificador_imo`. Para achar um imóvel pelo código, use `listar_imoveis` com `pesquisa`.
- **Respostas grandes:** cada contrato tem mais de 160 campos. Por padrão, `listar_contratos` não traz os dados embutidos de proprietários, inquilinos e imóveis (peça com `incluirProprietarios`, `incluirInquilinos` ou `incluirImoveis`), e cabem cerca de 10 contratos por resposta. O conector também remove campos vazios e envia JSON compacto.
- **Extrato do caixa:** a API devolve o período inteiro de uma vez (um mês pode ter mais de 500 lançamentos), então o conector pagina a resposta (`pagina`, `itensPorPagina`, padrão 100).
- **Despesas da imobiliária:** prefira `listar_contas_a_pagar`, que a API pagina. O extrato do caixa filtrado por categoria (`contasCategorias`) ignora a paginação e passa de 700 KB num mês.
- **DRE e fluxo de caixa:** use `calcular_dre` e `calcular_fluxo_caixa` (veja acima); o relatório 111A da Superlógica volta vazio pela API.

## 📝 Escrita (opcional, desligada por padrão)

Sem configuração extra, o conector **só lê**: nenhuma ferramenta de escrita é registrada. Cada operação de escrita é uma ferramenta própria, ligada individualmente por `SUPERLOGICA_ESCRITA`. São 44: todas as rotas `POST` e `PUT` da especificação, menos a importação de arquivos CSV. A API não tem `DELETE`.

### Operações com campos próprios

Três operações de baixo risco têm argumentos com nomes amigáveis:

| Ferramenta | O que grava | Rota da API | Anotações MCP |
| :---- | :---- | :---- | :---- |
| `adicionar_historico_contrato` | Uma anotação no histórico do contrato | `POST /contratos/historico` | não destrutiva, não idempotente |
| `cadastrar_manutencao` | Um chamado de manutenção novo | `POST /manutencoes` | não destrutiva, não idempotente |
| `atualizar_manutencao` | Situação, prioridade, categoria, previsão ou descrição de um chamado (substituir ou acrescentar uma linha) | `PUT /manutencoes` | destrutiva, idempotente |

### Demais operações (catálogo)

As outras 41 recebem o corpo da API em `campos`, com os nomes da Superlógica (ex.: `{ "ID_LANCAMENTO_IMOD": 9130, "VL_PAGAMENTO": 170 }`). Datas vão em DD/MM/AAAA ou AAAA-MM-DD, e o conector converte para MM/DD/AAAA. Quando a especificação documenta o corpo, só os campos dela são aceitos e os obrigatórios são conferidos. Quando não documenta, o conector aceita nomes no padrão da Superlógica, e a descrição da ferramenta avisa que o corpo não foi conferido. `atualizar_contrato`, `atualizar_imovel` e `atualizar_vistoria` leem o registro atual e enviam todos os campos documentados, mudando só os pedidos. Nas demais atualizações (`PUT`), envie todos os campos, porque a API substitui o registro.

| Ferramenta | O que grava | Rota da API | Risco | Corpo na spec | Anotações MCP |
| :---- | :---- | :---- | :---- | :---- | :---- |
| `cadastrar_contrato` | Cadastra um contrato de locação (aluguel, taxas, vencimento, inquilinos) | `POST /contratos` | 💰 financeira | documentado | não destrutiva, não idempotente |
| `atualizar_contrato` | Altera um contrato (aluguel, taxas, datas, inquilinos); lê o contrato e envia todos os campos, mudando só os pedidos | `PUT /contratos` | 💰 financeira | documentado | destrutiva, idempotente |
| `atualizar_historico_contrato` | Edita uma anotação existente do histórico do contrato | `PUT /contratos/historico` | padrão | **não documentado** | destrutiva, idempotente |
| `reajustar_contrato` | Aplica o reajuste do aluguel de um contrato | `POST /contratos/reajustar` | 💰 financeira | **não documentado** | destrutiva, não idempotente |
| `adiar_reajuste_contrato` | Adia o próximo reajuste do aluguel de um contrato | `POST /contratos/adiarreajuste` | 💰 financeira | **não documentado** | destrutiva, não idempotente |
| `cadastrar_imovel` | Cadastra um imóvel com endereço e proprietários | `POST /imoveis` | padrão | documentado | não destrutiva, não idempotente |
| `atualizar_imovel` | Altera o cadastro de um imóvel; lê o imóvel e envia todos os campos, mudando só os pedidos | `PUT /imoveis` | padrão | documentado | destrutiva, idempotente |
| `inativar_imovel` | Inativa um imóvel (desfaz com reativar_imovel) | `POST /imoveis/invalidar` | padrão | **não documentado** | destrutiva, idempotente |
| `reativar_imovel` | Reativa um imóvel inativado | `POST /imoveis/reativar` | padrão | **não documentado** | não destrutiva, idempotente |
| `cadastrar_encargo_imovel` | Cadastra um encargo (IPTU, condomínio etc.) num imóvel | `POST /imoveis/encargos` | 💰 financeira | documentado | não destrutiva, não idempotente |
| `atualizar_encargo_imovel` | Altera um encargo do imóvel; envie todos os campos do encargo, porque a API substitui o cadastro | `PUT /imoveis/encargos` | 💰 financeira | documentado | destrutiva, idempotente |
| `lancar_encargo_imovel` | Lança as parcelas de um encargo (ex.: IPTU do ano) | `POST /imoveis/putlancamentoencargo` | 💰 financeira | documentado | não destrutiva, não idempotente |
| `invalidar_lancamento_encargo` | Invalida um lançamento de encargo | `POST /imoveis/invalidarlancamentoencargo` | 💰 financeira | **não documentado** | destrutiva, não idempotente |
| `atualizar_historico_manutencao` | Registra ou edita o histórico de andamento de um chamado de manutenção | `PUT /manutencoes/historico` | padrão | **não documentado** | destrutiva, idempotente |
| `vincular_fornecedor_manutencao` | Vincula um fornecedor a um chamado de manutenção | `PUT /manutencoes/fornecedores` | padrão | **não documentado** | destrutiva, idempotente |
| `atualizar_orcamento_manutencao` | Registra ou altera o orçamento (valores) de uma manutenção | `PUT /manutencoes/orcamentos` | 💰 financeira | **não documentado** | destrutiva, idempotente |
| `aprovar_manutencao` | Aprova uma manutenção (e o orçamento dela) | `POST /manutencoes/aprovarmanutencao` | 💰 financeira | **não documentado** | destrutiva, não idempotente |
| `lancar_despesas_manutencao` | Lança no financeiro a despesa de uma manutenção | `POST /manutencoes/lancardespesas` | 💰 financeira | **não documentado** | destrutiva, não idempotente |
| `cadastrar_vistoria` | Agenda ou registra uma vistoria de entrada, saída ou periódica | `POST /vistorias` | padrão | documentado | não destrutiva, não idempotente |
| `atualizar_vistoria` | Altera data, status, vistoriador ou observação de uma vistoria; lê a vistoria e envia todos os campos, mudando só os pedidos | `PUT /vistorias` | padrão | documentado | destrutiva, idempotente |
| `adicionar_item_vistoria` | Adiciona um item (cômodo, objeto) a uma vistoria | `POST /vistorias/item` | padrão | **não documentado** | não destrutiva, não idempotente |
| `atualizar_item_vistoria` | Altera um item de uma vistoria | `PUT /vistorias/item` | padrão | **não documentado** | destrutiva, idempotente |
| `criar_modelo_vistoria` | Cria um modelo de vistoria | `POST /vistorias/modelos` | padrão | **não documentado** | não destrutiva, não idempotente |
| `atualizar_modelo_vistoria` | Altera um modelo de vistoria | `PUT /vistorias/modelos` | padrão | **não documentado** | destrutiva, idempotente |
| `gerar_laudo_vistoria` | Gera o laudo de uma vistoria no ERP | `POST /vistorias/gerarlaudo` | padrão | **não documentado** | não destrutiva, não idempotente |
| `atualizar_historico_vistoria` | Registra ou edita o histórico de uma vistoria | `PUT /vistorias/historico` | padrão | **não documentado** | destrutiva, idempotente |
| `cadastrar_despesa_contrato` | Lança uma despesa num contrato (valor, parcelas, débito e crédito) | `POST /despesas` | 💰 financeira | documentado | não destrutiva, não idempotente |
| `atualizar_despesa_contrato` | Altera um lançamento de despesa de contrato; envie todos os campos, porque a API substitui o lançamento | `PUT /despesas` | 💰 financeira | documentado | destrutiva, idempotente |
| `invalidar_despesa_contrato` | Invalida (cancela) uma despesa de contrato | `POST /despesas/invalidar` | 💰 financeira | **não documentado** | destrutiva, não idempotente |
| `liquidar_despesa_contrato` | Dá baixa (paga) numa despesa de contrato | `POST /despesas/liquidar` | 💰 financeira | **não documentado** | destrutiva, não idempotente |
| `estornar_despesa_contrato` | Estorna a liquidação de uma despesa de contrato | `POST /despesas/estornar` | 💰 financeira | **não documentado** | destrutiva, não idempotente |
| `atualizar_parcela_despesa` | Altera uma parcela de um lançamento de despesa | `PUT /despesas/putdespesa` | 💰 financeira | **não documentado** | destrutiva, idempotente |
| `lancar_despesa_adicional` | Lança uma despesa adicional num contrato | `POST /despesas/postdespesa` | 💰 financeira | **não documentado** | não destrutiva, não idempotente |
| `liquidar_parcela_despesa` | Dá baixa (paga) numa parcela específica de despesa | `POST /despesas/liquidardespesa` | 💰 financeira | **não documentado** | destrutiva, não idempotente |
| `lancar_despesa_principal` | Lança a despesa principal (aluguel) de um contrato | `POST /despesas/lancardespesaprincipal` | 💰 financeira | **não documentado** | não destrutiva, não idempotente |
| `converter_despesas_recorrentes` | Converte despesas recorrentes virtuais em lançamentos reais | `POST /despesas/converterrecorrentes` | 💰 financeira | **não documentado** | destrutiva, não idempotente |
| `cadastrar_despesa_imovel_vago` | Lança uma despesa num imóvel desocupado | `POST /imoveisdespesa` | 💰 financeira | documentado | não destrutiva, não idempotente |
| `atualizar_despesa_imovel_vago` | Altera uma despesa de imóvel desocupado; envie todos os campos, porque a API substitui o lançamento | `PUT /imoveisdespesa` | 💰 financeira | documentado | destrutiva, idempotente |
| `invalidar_despesa_imovel_vago` | Invalida (cancela) uma despesa de imóvel desocupado | `POST /imoveisdespesa/invalidar` | 💰 financeira | **não documentado** | destrutiva, não idempotente |
| `pagar_despesa_imovel_vago` | Liquida (paga) uma despesa de imóvel desocupado | `POST /imoveisdespesa/pagar` | 💰 financeira | **não documentado** | destrutiva, não idempotente |
| `remover_split_despesa_imovel_vago` | Remove a divisão (split) de uma despesa de imóvel desocupado | `POST /imoveisdespesa/removersplit` | 💰 financeira | **não documentado** | destrutiva, não idempotente |

**Operações financeiras (💰):** mexem com dinheiro (valores, despesas, encargos, reajustes, liquidações, orçamentos e o cadastro de contratos) ou desfazem lançamentos (invalidar, estornar). Têm cuidados extras:

- Não são ligadas por `SUPERLOGICA_ESCRITA=1`. Precisam aparecer pelo nome na lista, ou com `financeiro`, que liga todas elas, **e** de `SUPERLOGICA_ESCRITA_FINANCEIRA=1`. Sem as duas, o servidor não inicia.
- Qualquer campo de valor (`VL_*` ou `VALOR`, inclusive em parcelas) acima de `SUPERLOGICA_ESCRITA_VALOR_MAXIMO` (padrão: R$ 5.000) é recusado antes da prévia.
- A descrição da ferramenta começa com "DINHEIRO:", e a prévia traz um aviso para conferir valores, contas e datas.
- São marcadas como destrutivas, para o Claude pedir aprovação.

> **Não conferido com a API real:** 28 rotas do catálogo (além de `POST /contratos/historico`) não têm o corpo documentado na especificação. Antes de usar uma delas em produção, teste com um registro de homologação e confira os nomes dos campos com o suporte da Superlógica.

### Como funciona uma gravação

1. O Claude chama a ferramenta **sem** `confirmar`. O conector valida os argumentos, monta o corpo exato que seria enviado e devolve uma **prévia** com um `idPrevia`. Nada é gravado. Em `atualizar_manutencao`, o conector lê o chamado atual e a prévia mostra os valores atuais dos campos que mudam.
2. O Claude mostra a prévia ao usuário. Só com a aprovação dele chama de novo com os **mesmos argumentos**, `confirmar: true` e o `idPrevia`.
3. O conector monta o corpo de novo e confere que é idêntico ao da prévia. O `idPrevia` é assinado (HMAC-SHA256), expira em 10 minutos e vale uma vez só. Se os argumentos mudaram, ou se o chamado foi alterado no ERP entre a prévia e a confirmação, a gravação é recusada e é preciso gerar outra prévia.

`atualizar_manutencao` envia o chamado inteiro (a API usa `PUT`), com os valores atuais e só as mudanças pedidas, para nenhum campo ser apagado. Os códigos de situação, prioridade, categoria e solicitante são os da Superlógica; veja os usados com `listar_manutencoes` e `completo: true`.

**Auditoria:** cada prévia, tentativa, sucesso, falha ou recusa gera uma linha JSON em stderr (prefixo `[auditoria]`) e, se `SUPERLOGICA_AUDITORIA_ARQUIVO` estiver definida, no fim desse arquivo (JSON Lines, permissão 600). Cada linha tem data e hora, operador, ferramenta, método, rota, o fim do `idPrevia`, o hash do corpo e os campos enviados. Textos livres (descrição, anotação) não são gravados: vão só o tamanho e o hash, e documentos passam pela máscara. Se a linha da tentativa não puder ser escrita no arquivo, nada é enviado à API.

> **Não conferido com a API real:** a especificação do SwaggerHub documenta o corpo de `/manutencoes` (`ManutencoesPostRequest` e `ManutencoesPutRequest`), mas não o de `POST /contratos/historico`. O conector envia `ID_CONTRATO_CON` e `ST_TEXTO_HCO`, os nomes dos campos que a leitura do histórico devolve. Teste com um contrato de homologação antes de usar em produção.

| Variável | Padrão | Descrição |
| :---- | :---- | :---- |
| `SUPERLOGICA_ESCRITA` | vazio (desligada) | `1` liga todas as operações **não financeiras**; uma lista separada por vírgulas liga só as citadas (ex.: `cadastrar_manutencao,atualizar_manutencao`), e `financeiro` na lista liga todas as financeiras. Nome desconhecido impede o servidor de iniciar |
| `SUPERLOGICA_ESCRITA_FINANCEIRA` | vazio | `1` libera as operações financeiras que estiverem na lista. Sem ela, listar uma financeira impede o servidor de iniciar |
| `SUPERLOGICA_ESCRITA_VALOR_MAXIMO` | `5000` | Teto, em reais, de qualquer valor enviado por uma operação financeira |
| `SUPERLOGICA_ESCRITA_ACCESS_TOKEN` | o token de leitura | Token de um usuário **próprio para a escrita**, com permissão só nos módulos necessários. Sem ele, o conector usa o token de leitura e avisa no log |
| `SUPERLOGICA_ESCRITA_APP_TOKEN` | o `SUPERLOGICA_APP_TOKEN` | Token da aplicação para a escrita, se for outro |
| `SUPERLOGICA_AUDITORIA_ARQUIVO` | vazio (só stderr) | Arquivo JSON Lines de auditoria. No Docker, aponte para um volume |
| `SUPERLOGICA_ESCRITA_OPERADOR` | `nao-informado` | Quem opera o conector, gravado na auditoria (ex.: `atendimento`) |
| `SUPERLOGICA_ESCRITA_SEGREDO` | aleatório a cada início | Chave das prévias (32+ caracteres, `openssl rand -hex 32`). Só é necessária com mais de uma instância |
| `SUPERLOGICA_ESCRITA_VALIDADE_MIN` | `10` | Validade de uma prévia, em minutos (1 a 60) |

No Claude, deixe as ferramentas de escrita com **"Pedir permissão"** (o padrão para ferramentas que não são somente leitura): assim cada gravação também passa pela aprovação do próprio Claude, além da prévia.

## 🔑 Credenciais

Gere o `app_token` e o `access_token` no Superlógica. Crie um **usuário dedicado, só de consulta**: o token herda as permissões de quem o gerou. A Superlógica cobra por integrações via API desde 01/07/2026; confirme com o suporte se a sua integração entra nessa cobrança.

| Variável | Padrão | Descrição |
| :---- | :---- | :---- |
| `SUPERLOGICA_APP_TOKEN` | | Token da aplicação |
| `SUPERLOGICA_ACCESS_TOKEN` | | Token de acesso do usuário |
| `SUPERLOGICA_BASE_URL` | `https://apps.superlogica.net/imobiliaria/api` | URL da API Imobiliárias (só HTTPS) |
| `SUPERLOGICA_FINANCEIRO_BASE_URL` | `https://api.superlogica.net/v2/financeiro` | URL da API Financeiro (só HTTPS) |
| `MCP_TIMEOUT_MS` | `20000` | Tempo máximo de espera por resposta |
| `MCP_MAX_RESPONSE_CHARS` | `40000` | Tamanho máximo da resposta; acima disso é cortada em registros inteiros, com aviso |
| `MCP_MASK_SENSITIVE` | `true` | Mascara CPF/CNPJ e dados bancários |
| `MCP_NOME` | `Superlogica ERP` | Nome que o Claude mostra ao adicionar o conector |

Os nomes antigos `SUPERLOGICA_TIMEOUT_MS`, `SUPERLOGICA_MAX_RESPONSE_CHARS` e `SUPERLOGICA_MASK_SENSITIVE` continuam aceitos.

## 💻 Claude Desktop

Mais simples: instale a extensão `superlogica-erp-<versão>.mcpb` das [releases](https://github.com/danielsdian/mcp-superlogica-imobiliarias/releases) (dois cliques). O formulário pede os tokens e as opções de escrita, e os tokens ficam no cofre do sistema. Ou configure à mão:

```json
{
  "mcpServers": {
    "superlogica-erp": {
      "command": "node",
      "args": ["C:\\Users\\voce\\mcp-superlogica-imobiliarias\\connectors\\superlogica-erp\\dist\\index.js"],
      "env": {
        "SUPERLOGICA_APP_TOKEN": "...",
        "SUPERLOGICA_ACCESS_TOKEN": "..."
      }
    }
  }
}
```

## 🌐 Servidor remoto

Imagem pronta, para amd64 e arm64: `ghcr.io/danielsdian/mcp-superlogica-imobiliarias/superlogica-erp:<versão>` (ou `latest`, a última release). Mudanças por versão no [CHANGELOG do conector](CHANGELOG.md). Exemplo de `compose.yaml` e regras de exposição em [DOCKER.md](../../DOCKER.md).

**Verificar a imagem:** as imagens versionadas têm atestado de proveniência Sigstore. Confira com `gh attestation verify oci://<imagem>:<versão> --repo danielsdian/mcp-superlogica-imobiliarias --signer-workflow danielsdian/mcp-superlogica-imobiliarias/.github/workflows/docker.yml` ([detalhes](../../README.md#verify-releases)). Imagens:

- `ghcr.io/danielsdian/mcp-superlogica-imobiliarias/superlogica-erp:<versão>`

A proveniência e o SBOM do BuildKit ficam na própria imagem: `docker buildx imagetools inspect ghcr.io/danielsdian/mcp-superlogica-imobiliarias/superlogica-erp:<versão> --format '{{json .Provenance}}'` (troque `.Provenance` por `.SBOM`). O atestado Sigstore existe nas imagens das releases desde 18/12/2026.

## 🔒 Segurança

Somente leitura por padrão (escrita só com `SUPERLOGICA_ESCRITA`, com prévia, confirmação e auditoria), com máscara LGPD aplicada pelo núcleo compartilhado ([`packages/core`](../../packages/core)) antes de qualquer dado chegar ao Claude. Veja o [caso de segurança](../../ASSURANCE_CASE.md) e a [política de segurança](../../SECURITY.md).

[⬅️ Voltar ao catálogo de conectores](../../README.md)

<!-- release: proveniencia SLSA -->
