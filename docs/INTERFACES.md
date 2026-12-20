# Interfaces externas

<!-- Gerado por scripts/gerar-interfaces.mjs (npm run interfaces). Não edite à mão. -->

Referência das interfaces de cada conector: ferramentas MCP, rotas HTTP e variáveis de ambiente.

- **Saída:** toda resposta é JSON compacto, passa pela máscara LGPD (CPF/CNPJ, RG, dados bancários, segredos) e é cortada em registros inteiros acima de `MCP_MAX_RESPONSE_CHARS`; erros voltam com `isError`.
- **Escrita:** desligada por padrão. Sem `confirmar`, devolve a prévia e um `idPrevia`; grava só com `confirmar: true` e esse `idPrevia`.
- **WhatsApp:** `transcrever_audios` só existe com `WA_TRANSCRICAO_URL`; nenhuma ferramenta envia mensagens.

## Ferramentas MCP

### superlogica-erp (77)

| Ferramenta | Modo | Parâmetros (`?` = opcional) |
| :---- | :---- | :---- |
| `listar_contratos` | leitura | `id?`, `status?`, `incluirProprietarios?`, `incluirInquilinos?`, `incluirImoveis?`, `inquilinos?`, `proprietarios?`, `imoveis?`, `pagina?`, `itensPorPagina?` |
| `historico_contrato` | leitura | `id` |
| `listar_imoveis` | leitura | `id?`, `pesquisa?`, `proprietarios?`, `status?`, `pagina?`, `itensPorPagina?` |
| `listar_cidades_bairros` | leitura | `tipo` |
| `listar_encargos_imovel` | leitura | `idImovel` |
| `listar_lancamentos_iptu` | leitura | `pagina?`, `itensPorPagina?` |
| `listar_manutencoes` | leitura | `id?`, `idImovel?`, `idContrato?`, `status?`, `completo?`, `pagina?`, `itensPorPagina?` |
| `listar_vistorias` | leitura | `id?`, `idImovel?`, `idContrato?`, `tipo?`, `pagina?`, `itensPorPagina?` |
| `detalhar_manutencao` | leitura | `dado`, `idManutencao?`, `pagina?`, `itensPorPagina?` |
| `detalhar_vistoria` | leitura | `dado`, `idVistoria?`, `pagina?`, `itensPorPagina?` |
| `listar_despesas_contrato` | leitura | `id?`, `idContrato?`, `dataInicio?`, `dataFim?`, `pagina?`, `itensPorPagina?` |
| `listar_despesas_imoveis_vagos` | leitura | `id?`, `idImovel?`, `dataInicio?`, `dataFim?`, `detalhado?`, `pagina?`, `itensPorPagina?` |
| `listar_cobrancas` | leitura | `status?`, `dataInicio?`, `dataFim?`, `idContrato?`, `idCliente?`, `apenasColunasPrincipais?`, `pagina?`, `itensPorPagina?` |
| `listar_pessoas` | leitura | `papel?`, `id?`, `pesquisa?`, `completo?`, `pagina?`, `itensPorPagina?` |
| `listar_repasses` | leitura | `apenasNaoRepassados?`, `status?`, `semBoleto?`, `idImovel?`, `idContrato?`, `idImovelSemContrato?`, `idLancamento?`, `proprietariosSemContrato?`, `dataInicio?`, `dataFim?`, `pagina?`, `itensPorPagina?` |
| `listar_inadimplencia` | leitura | `apenasColunasPrincipais?`, `pagina?`, `itensPorPagina?` |
| `consultar_extrato_caixa` | leitura | `dataInicio`, `dataFim`, `idConta?`, `tipo?`, `pagina?`, `itensPorPagina?` |
| `consultar_saldo_caixa` | leitura | `idConta?` |
| `listar_contas_bancarias` | leitura | - |
| `listar_cobrancas_financeiro` | leitura | `status?`, `dataInicio?`, `dataFim?`, `porDataDeCredito?`, `clientes?`, `idConta?`, `completo?`, `pagina?`, `itensPorPagina?` |
| `listar_contas_a_pagar` | leitura | `status?`, `dataInicio?`, `dataFim?`, `completo?`, `pagina?`, `itensPorPagina?` |
| `listar_plano_de_contas` | leitura | `id?` |
| `listar_centros_custo` | leitura | `id?`, `pesquisa?` |
| `listar_fornecedores` | leitura | `id?`, `pesquisa?`, `completo?`, `pagina?`, `itensPorPagina?` |
| `listar_clientes_financeiro` | leitura | `id?`, `pesquisa?`, `completo?`, `pagina?`, `itensPorPagina?` |
| `listar_clientes_por_situacao` | leitura | `situacao`, `posicaoEm?`, `clientes?`, `completo?`, `pagina?`, `itensPorPagina?` |
| `listar_receitas_avulsas` | leitura | `apenasForaDeCobranca?`, `clientes?`, `completo?`, `pagina?`, `itensPorPagina?` |
| `listar_notas_fiscais` | leitura | `dataInicio?`, `dataFim?`, `status?`, `clientes?`, `completo?`, `pagina?`, `itensPorPagina?` |
| `listar_formas_pagamento` | leitura | - |
| `situacao_imovel` | leitura | `codigo?`, `id?`, `maxItens?` |
| `situacao_pessoa` | leitura | `nome?`, `cpfCnpj?`, `id?`, `incluirEncerrados?`, `maxItens?` |
| `calcular_dre` | leitura | `dataInicio`, `dataFim`, `regime?`, `nivel?`, `idPlano?`, `idConta?` |
| `calcular_fluxo_caixa` | leitura | `dataInicio`, `dataFim`, `agruparPor?`, `idConta?` |
| `adicionar_historico_contrato` | escrita | `idContrato`, `texto`, `confirmar?`, `idPrevia?` |
| `cadastrar_manutencao` | escrita | `idContrato`, `descricao`, `idImovel?`, `idProprietario?`, `idInquilino?`, `solicitante?`, `prioridade?`, `situacao?`, `categoria?`, `dataCriacao?`, `previsaoEntrega?`, `horaPrevisaoEntrega?`, `confirmar?`, `idPrevia?` |
| `atualizar_manutencao` | escrita | `idManutencao`, `descricao?`, `acrescentarDescricao?`, `prioridade?`, `situacao?`, `categoria?`, `previsaoEntrega?`, `horaPrevisaoEntrega?`, `confirmar?`, `idPrevia?` |
| `cadastrar_contrato` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `atualizar_contrato` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `atualizar_historico_contrato` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `reajustar_contrato` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `adiar_reajuste_contrato` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `cadastrar_imovel` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `atualizar_imovel` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `inativar_imovel` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `reativar_imovel` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `cadastrar_encargo_imovel` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `atualizar_encargo_imovel` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `lancar_encargo_imovel` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `invalidar_lancamento_encargo` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `atualizar_historico_manutencao` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `vincular_fornecedor_manutencao` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `atualizar_orcamento_manutencao` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `aprovar_manutencao` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `lancar_despesas_manutencao` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `cadastrar_vistoria` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `atualizar_vistoria` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `adicionar_item_vistoria` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `atualizar_item_vistoria` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `criar_modelo_vistoria` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `atualizar_modelo_vistoria` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `gerar_laudo_vistoria` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `atualizar_historico_vistoria` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `cadastrar_despesa_contrato` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `atualizar_despesa_contrato` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `invalidar_despesa_contrato` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `liquidar_despesa_contrato` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `estornar_despesa_contrato` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `atualizar_parcela_despesa` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `lancar_despesa_adicional` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `liquidar_parcela_despesa` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `lancar_despesa_principal` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `converter_despesas_recorrentes` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `cadastrar_despesa_imovel_vago` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `atualizar_despesa_imovel_vago` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `invalidar_despesa_imovel_vago` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `pagar_despesa_imovel_vago` | escrita | `campos`, `confirmar?`, `idPrevia?` |
| `remover_split_despesa_imovel_vago` | escrita | `campos`, `confirmar?`, `idPrevia?` |

### google-contatos (6)

| Ferramenta | Modo | Parâmetros (`?` = opcional) |
| :---- | :---- | :---- |
| `buscar_contatos_google` | leitura | `busca`, `limite?` |
| `listar_contatos_google` | leitura | `porPagina?`, `proximaPagina?` |
| `detalhar_contato_google` | leitura | `id` |
| `comparar_contatos_erp_google` | leitura | `pessoas`, `incluirIguais?` |
| `atualizar_contato_google` | escrita | `id`, `nome?`, `adicionarTelefones?`, `removerTelefones?`, `adicionarEmails?`, `removerEmails?`, `acrescentarObservacao?`, `marcador?`, `confirmar?`, `idPrevia?` |
| `criar_contato_google` | escrita | `nome`, `telefones?`, `emails?`, `observacao?`, `marcador?`, `confirmar?`, `idPrevia?` |

### scaza (5)

| Ferramenta | Modo | Parâmetros (`?` = opcional) |
| :---- | :---- | :---- |
| `listar_imoveis_scaza` | leitura | `busca?`, `limite?`, `deslocamento?` |
| `situacao_imovel_scaza` | leitura | `idIntegracao`, `somenteInadimplentes?` |
| `consultar_debitos_scaza` | leitura | `idsIntegracao?`, `idsTipoConta?`, `somenteInadimplentes?`, `vencimentoInicio?`, `vencimentoFim?`, `limite?` |
| `listar_inconsistencias_scaza` | leitura | `idsIntegracao?`, `idsTipoConta?`, `limite?` |
| `listar_cadastros_scaza` | leitura | `cadastro`, `busca?` |

### whatsapp (10)

| Ferramenta | Modo | Parâmetros (`?` = opcional) |
| :---- | :---- | :---- |
| `aviso_limite` | leitura | `mostradas`, `limite` |
| `buscar_conversa_por_telefone` | leitura | `telefones`, `Field(min_length=1?`, `max_length=MAX_TELEFONES?`, `description="Telefones em qualquer formato."?` |
| `buscar_mensagens` | leitura | `termo`, `Field(min_length=1?`, `max_length=200?`, `description="Texto a encontrar."?` |
| `conversas_sem_resposta` | leitura | `dias`, `Field(ge=1?`, `le=90?`, `description="Só conversas cuja última mensagem caiu nessa janela."?` |
| `ler_conversa` | leitura | `contato`, `de?`, `ate?`, `ultimas`, `Field(ge=1?`, `le=MAX_LINHAS?`, `description="Quantas das mensagens mais recentes."?` |
| `listar_contatos` | leitura | `busca?`, `limite`, `Field(ge=1?`, `le=MAX_LINHAS?`, `description="Máximo de contatos."?` |
| `listar_conversas` | leitura | `busca?`, `ativas_nos_ultimos_dias`, `Field(ge=1?`, `le=3650?`, `description="Só com mensagem nesse período."?` |
| `mensagens_recentes` | leitura | `horas`, `Field(ge=1?`, `le=24 * 31?`, `description="Janela?`, `em horas."` |
| `preparar_resposta` | leitura | `contato`, `Field(description="Nome ou telefone de uma conversa 1?` |
| `transcrever_audios` | leitura | `ids`, `Field(min_length=1?`, `max_length=MAX_IDS?`, `description="Ids dos áudios?`, `como em [áudio 0` |

## Rotas HTTP

| Rota | Método | Conector | Uso |
| :---- | :---- | :---- | :---- |
| `/mcp` | `POST` | Node (`MCP_TRANSPORTE=http`) | MCP Streamable HTTP sem estado; com OAuth exige `Authorization: Bearer <JWT>` |
| `/healthz` | `GET` | Node | Saúde do container, sem autenticação |
| `/.well-known/oauth-protected-resource` | `GET` | Node e WhatsApp, com OAuth | Metadados do recurso protegido (RFC 9728) |
| `/mcp` ou `/<WA_MCP_TOKEN>/mcp` | `POST` | WhatsApp | MCP Streamable HTTP; `/mcp` só com OAuth |

## Variáveis de ambiente

Comentários e exemplos em [`.env.example`](../.env.example); detalhes no README de cada conector e em [DOCKER.md](../DOCKER.md).

| Variável | Grupo | Obrigatória | Exemplo ou padrão |
| :---- | :---- | :---- | :---- |
| `SUPERLOGICA_APP_TOKEN` | superlogica-erp | sim | - |
| `SUPERLOGICA_ACCESS_TOKEN` | superlogica-erp | sim | - |
| `SUPERLOGICA_BASE_URL` | superlogica-erp | não | `https://apps.superlogica.net/imobiliaria/api` |
| `SUPERLOGICA_FINANCEIRO_BASE_URL` | superlogica-erp | não | `https://api.superlogica.net/v2/financeiro` |
| `SUPERLOGICA_ESCRITA` | superlogica-erp | não | - |
| `SUPERLOGICA_ESCRITA_FINANCEIRA` | superlogica-erp | não | - |
| `SUPERLOGICA_ESCRITA_VALOR_MAXIMO` | superlogica-erp | não | `5000` |
| `SUPERLOGICA_ESCRITA_ACCESS_TOKEN` | superlogica-erp | não | - |
| `SUPERLOGICA_ESCRITA_APP_TOKEN` | superlogica-erp | não | - |
| `SUPERLOGICA_AUDITORIA_ARQUIVO` | superlogica-erp | não | `/auditoria/erp-escrita.jsonl` |
| `SUPERLOGICA_ESCRITA_OPERADOR` | superlogica-erp | não | `atendimento` |
| `SUPERLOGICA_ESCRITA_SEGREDO` | superlogica-erp | não | - |
| `SUPERLOGICA_ESCRITA_VALIDADE_MIN` | superlogica-erp | não | `10` |
| `GOOGLE_CLIENT_ID` | google-contatos | sim | - |
| `GOOGLE_CLIENT_SECRET` | google-contatos | sim | - |
| `GOOGLE_REFRESH_TOKEN` | google-contatos | sim | - |
| `GOOGLE_CONTATOS_DESCRICAO` | google-contatos | não | - |
| `GOOGLE_CONTATOS_ESCRITA` | google-contatos | não | `false` |
| `GOOGLE_CONTATOS_AUDITORIA_ARQUIVO` | google-contatos | não | `/data/auditoria-google.jsonl` |
| `SCAZA_USUARIO` | scaza | sim | - |
| `SCAZA_SENHA` | scaza | sim | - |
| `SCAZA_URL` | scaza | não | `https://api.scaza.com.br/integracao` |
| `WA_MCP_TOKEN` | whatsapp | sim | - |
| `WA_DB` | whatsapp | não | `/data/messages.db` |
| `WA_CONTA` | whatsapp | não | `trabalho` |
| `WA_DESCRICAO` | whatsapp | não | - |
| `WA_EU` | whatsapp | não | `Eu` |
| `WA_MCP_HOST` | whatsapp | não | `mcp.exemplo.com.br` |
| `WA_MCP_PORT` | whatsapp | não | `8765` |
| `WA_MCP_TRANSPORT` | whatsapp | não | `stdio` |
| `WA_TRANSCRICAO_URL` | whatsapp | não | `http://whisper:8080/v1/audio/transcriptions` |
| `WA_TRANSCRICAO_TOKEN` | whatsapp | não | - |
| `WA_TRANSCRICAO_MODELO` | whatsapp | não | `whisper-1` |
| `WA_TRANSCRICAO_TIMEOUT` | whatsapp | não | `120` |
| `WA_AUDIOS` | whatsapp | não | `/data/audios` |
| `MCP_TRANSPORTE` | Servidor remoto | não | `stdio` |
| `MCP_HTTP_PORTA` | Servidor remoto | não | `8080` |
| `MCP_LIMITE_POR_MINUTO` | Servidor remoto | não | `120` |
| `MCP_URL_PUBLICA` | Servidor remoto | não | `https://mcp.exemplo.com.br/erp/mcp` |
| `MCP_OAUTH_EMISSOR` | Servidor remoto | não | `https://login.exemplo.com.br/` |
| `MCP_OAUTH_USUARIOS` | Servidor remoto | não | `voce@exemplo.com.br` |
| `MCP_OAUTH_AUDIENCIA` | Servidor remoto | não | - |
| `MCP_OAUTH_JWKS_URL` | Servidor remoto | não | - |
| `MCP_OAUTH_ESCOPOS` | Servidor remoto | não | - |
| `MCP_TIMEOUT_MS` | Opcionais, valem para todos os conectores Node | não | `20000` |
| `MCP_MAX_RESPONSE_CHARS` | Opcionais, valem para todos os conectores Node | não | `40000` |
| `MCP_MASK_SENSITIVE` | Opcionais, valem para todos os conectores Node | não | `true` |
