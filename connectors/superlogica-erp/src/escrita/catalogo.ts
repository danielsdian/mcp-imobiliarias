// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Catálogo das demais operações de escrita da API Imobiliárias (todas as rotas POST/PUT da
 * especificação do SwaggerHub v1.0.0, menos a importação de arquivos CSV).
 *
 * Cada entrada é UMA ferramenta, com rota e método fixos. O corpo vem em `campos`:
 * - quando a spec documenta o corpo (`campos` abaixo), só esses nomes são aceitos e os
 *   obrigatórios são conferidos;
 * - quando não documenta (`campos` ausente), aceita nomes no padrão da Superlógica
 *   (ex.: ID_LANCAMENTO_IMOD), e a ferramenta avisa que o corpo não foi conferido.
 *
 * Risco "financeiro": mexe com dinheiro (valores, despesas, encargos, reajustes, liquidações) ou
 * desfaz lançamentos (invalidar, estornar). Exige ligar por nome e SUPERLOGICA_ESCRITA_FINANCEIRA=1,
 * e os valores passam pelo teto SUPERLOGICA_ESCRITA_VALOR_MAXIMO.
 */

export type Risco = "padrao" | "financeiro";

export interface Mesclagem {
  /** Rota GET que devolve o registro atual (filtrada por id). */
  leitura: "/contratos" | "/imoveis" | "/vistorias";
  /** Campo com o ID nos `campos` (maiúsculo) e no registro lido (minúsculo). */
  campoId: string;
}

export interface OperacaoCatalogo {
  name: string;
  title: string;
  /** O que a operação faz, para a descrição da ferramenta. */
  resumo: string;
  metodo: "POST" | "PUT";
  rota: string;
  risco: Risco;
  /** Desfaz ou substitui algo existente. */
  destrutiva: boolean;
  /** Repetir a mesma chamada dá o mesmo resultado. */
  idempotente: boolean;
  /** Campos documentados na spec. Ausente = corpo não documentado. */
  campos?: readonly string[];
  obrigatorios?: readonly string[];
  /** PUT de cadastro inteiro: lê o registro atual e envia todos os campos, mudando só os pedidos. */
  mesclar?: Mesclagem;
}

const CONTRATO = [
  "ID_CONTRATO_CON",
  "ID_IMOVEL_IMO",
  "ID_TIPO_CON",
  "DT_INICIO_CON",
  "DT_FIM_CON",
  "VL_ALUGUEL_CON",
  "TX_ADM_CON",
  "FL_TXADMVALORFIXO_CON",
  "NM_DIAVENCIMENTO_CON",
  "INQUILINOS",
  "TX_LOCACAO_CON",
  "ID_INDICEREAJUSTE_CON",
  "NM_MESREAJUSTE_CON",
  "DT_ULTIMOREAJUSTE_CON",
  "FL_MESFECHADO_CON",
  "ID_CONTABANCO_CB",
  "FL_DIAFIXOREPASSE_CON",
  "NM_DIAREPASSE_CON",
  "FL_MESVENCIDO_CON",
  "FL_DIMOB_CON",
  "ID_FILIAL_FIL",
  "ST_OBSERVACAO_CON",
  "NM_REPASSEGARANTIDO_CON",
  "FL_GARANTIA_CON",
  "FL_SEGUROINCENDIO_CON",
  "FL_ENDCOBRANCA_CON",
] as const;
const CONTRATO_OBRIG = CONTRATO.filter((c) => c !== "ID_CONTRATO_CON");

const IMOVEL = [
  "ID_IMOVEL_IMO",
  "ST_TIPO_IMO",
  "ST_CEP_IMO",
  "ST_ENDERECO_IMO",
  "ST_NUMERO_IMO",
  "ST_COMPLEMENTO_IMO",
  "ST_BAIRRO_IMO",
  "ST_CIDADE_IMO",
  "ST_ESTADO_IMO",
  "PROPRIETARIOS_BENEFICIARIOS",
  "ST_IDENTIFICADOR_IMO",
  "VL_ALUGUEL_IMO",
  "VL_VENDA_IMO",
  "TX_ADM_IMO",
  "FL_TXADMVALORFIXO_IMO",
] as const;
const IMOVEL_OBRIG = [
  "ST_TIPO_IMO",
  "ST_CEP_IMO",
  "ST_ENDERECO_IMO",
  "ST_BAIRRO_IMO",
  "ST_CIDADE_IMO",
  "PROPRIETARIOS_BENEFICIARIOS",
];

const ENCARGO = [
  "ID_CONTRATO_CON",
  "ID_ENCARGOS_IMOE",
  "ID_IMOVEL_IMOE",
  "NM_CATEGORIA_IMOE",
  "ID_SERVICOENCARGO_IMOE",
  "ST_CODIGOENCARGO_IMOE",
  "NM_DEBITOENCARGO_IMOE",
  "NM_CREDITOENCARGO_IMOE",
  "ID_FORNECEDORENCARGO_IMOE",
  "TX_FRACAOENCARGO_IMOE",
  "NM_FORMAPAGAMENTOENCARGO_IMOE",
  "NM_TIPOENCARGO_IMOE",
  "NM_PARCELASENCARGO_IMOE",
  "VL_VALORTOTALDOENCARGO_IMOE",
  "VL_VALORAVISTAENCARGO_IMOE",
] as const;
const ENCARGO_OBRIG = ["ID_ENCARGOS_IMOE", "ID_IMOVEL_IMOE", "NM_CATEGORIA_IMOE", "ST_CODIGOENCARGO_IMOE"];

const LANCAMENTO_ENCARGO = [
  "ID_IMOVEL_IMOE",
  "ST_CODIGO_IIL",
  "NM_ANO_IIL",
  "FL_STATUS_IIL",
  "VL_TOTAL_IIL",
  "NM_PARCELAS_IIL",
  "TX_DESCONTO_IIL",
  "ST_CODIGOBARRAS_IIL",
  "FL_FORMAPAGAMENTO_IIL",
  "VL_PRIMEIRAPACELA_IIL",
  "DT_VENCIMENTOPRIMEIRAPACELA_IIL",
  "ID_TERCEIRO_FAV",
  "ID_DEBITO_IMOD",
  "ID_CREDITO_IMOD",
  "ID_CONTRATO_CON",
  "FL_SEMPRECOBRARDOPROP_IIL",
  "ST_DADOSPARCELAS_IIL",
  "FL_LANCAMENTOVIAINTEGRACAO_IIL",
  "FL_COBRARTXADM_IMOD",
  "ID_CONTABANCO_CB",
  "ST_COMPLEMENTO_IIL",
  "ID_ENCARGOS_IMOE",
  "NM_TIPOENCARGO_IMOE",
] as const;

const VISTORIA_POST = [
  "ID_IMOVEL_IMO",
  "ID_CONTRATO_CON",
  "DT_VISTORIA_VIS",
  "FL_TIPO_VIS",
  "ID_VISTORIADOR_VIS",
  "ST_OBSERVACAO_VIS",
] as const;
const VISTORIA_PUT = [
  "ID_VISTORIA_VIS",
  "DT_VISTORIA_VIS",
  "FL_STATUS_VIS",
  "ST_OBSERVACAO_VIS",
  "ID_VISTORIADOR_VIS",
] as const;

const DESPESA_CONTRATO_POST = [
  "ID_IMOVEL_IMO",
  "ID_CONTRATO_CON",
  "DT_LANCAMENTO_IMOD",
  "VALOR",
  "ID_PRODUTO_PRD",
  "ST_COMPLEMENTO",
  "ID_DEBITO_IMOD",
  "ID_CREDITO_IMOD",
  "ID_FORMAPAGAMENTO_IMOD",
  "NM_PARCELAS",
  "NM_PARCELAS_FIM",
  "NM_DIAVENCIMENTO_CON",
  "DT_COMPETENCIA_IMOD",
  "ID_CONTABANCO_CB",
  "FL_COBRARTXADM_IMOD",
  "ID_TERCEIRO_FAV",
  "ST_CODIGOBARRAS_MOV",
  "DESPESAS_PARCELA",
  "DT_REFERENCIA_IMOD",
  "VL_VALOR_IMOD",
  "ST_COMPLEMENTO_IMOD",
] as const;
const DESPESA_CONTRATO_POST_OBRIG = [
  "ID_IMOVEL_IMO",
  "ID_CONTRATO_CON",
  "DT_LANCAMENTO_IMOD",
  "VALOR",
  "ID_PRODUTO_PRD",
  "ID_DEBITO_IMOD",
  "ID_CREDITO_IMOD",
  "ID_FORMAPAGAMENTO_IMOD",
  "NM_PARCELAS",
  "NM_PARCELAS_FIM",
  "NM_DIAVENCIMENTO_CON",
  "DT_COMPETENCIA_IMOD",
  "ID_CONTABANCO_CB",
  "FL_COBRARTXADM_IMOD",
];
const DESPESA_CONTRATO_PUT = [
  "ID_LANCAMENTO_IMOD",
  "DT_REFERENCIA_IMOD",
  "VL_VALOR_IMOD",
  "ID_PRODUTO_PRD",
  "ST_COMPLEMENTO_IMOD",
  "ID_DEBITO_IMOD",
  "ID_CREDITO_IMOD",
  "ID_FORMAPAGAMENTO_IMOD",
  "NM_DIAVENCIMENTO_CON",
  "DT_COMPETENCIA_IMOD",
  "ID_CONTABANCO_CB",
  "FL_COBRARTXADM_IMOD",
  "ID_TERCEIRO_FAV",
] as const;
const DESPESA_CONTRATO_PUT_OBRIG = DESPESA_CONTRATO_PUT.filter(
  (c) => c !== "ST_COMPLEMENTO_IMOD" && c !== "ID_TERCEIRO_FAV",
);

const DESPESA_VAGO_POST = [
  "VL_VALOR_IMOD",
  "DT_REFERENCIA_IMOD",
  "ST_COMPLEMENTO_IMOD",
  "ID_CONTRATO_CON",
  "ID_PRODUTO_PRD",
  "LANCAR_SEM_CONTRATO",
  "ID_IMOVEL_IMO",
  "DT_LANCAMENTO_IMOD",
  "VALOR",
  "ST_COMPLEMENTO",
  "ID_DEBITO_IMOD",
  "ID_PROPRIETARIODEBITO_IMOD",
  "ID_CREDITO_IMOD",
  "ID_PROPRIETARIOCREDITO_IMOD",
  "ID_TERCEIRO_FAV",
  "ID_FORMAPAGAMENTO_IMOD",
  "NM_PARCELAS",
  "NM_PARCELAS_FIM",
  "NM_DIAVENCIMENTO_CON",
  "DT_COMPETENCIA_IMOD",
  "ID_CONTABANCO_CB",
  "FL_COBRARTXADM_IMOD",
  "FL_REPASSAR_IMOD",
  "DESPESAS_PARCELA",
] as const;
const DESPESA_VAGO_POST_OBRIG = [
  "DT_REFERENCIA_IMOD",
  "ID_CONTRATO_CON",
  "ID_IMOVEL_IMO",
  "DT_LANCAMENTO_IMOD",
  "ST_COMPLEMENTO",
  "ID_DEBITO_IMOD",
  "ID_CREDITO_IMOD",
  "ID_FORMAPAGAMENTO_IMOD",
  "NM_PARCELAS",
  "NM_PARCELAS_FIM",
  "NM_DIAVENCIMENTO_CON",
  "DT_COMPETENCIA_IMOD",
  "ID_CONTABANCO_CB",
  "ID_PRODUTO_PRD",
  "LANCAR_SEM_CONTRATO",
];
const DESPESA_VAGO_PUT = [
  ...DESPESA_VAGO_POST,
  "ID_LANCAMENTO_IMOD",
  "ID_LANCAMENTO_IMODM",
  "VENCIMENTO",
  "DT_LIQUIDACAO_MOV",
  "LIQUIDAR_USANDO_VENCIMENTO",
  "NM_NUMERO_CH",
  "VL_PAGAMENTO",
  "ID_DEBITO_IMODM",
  "ID_CREDITO_IMODM",
  "ID_LANCAMENTOCREDITO_IMOD",
  "VL_DESPESA",
  "ST_CODIGOBARRAS_MOV",
  "FL_CONCILIADO_IMOD",
] as const;
const DESPESA_VAGO_PUT_OBRIG = [
  "ID_LANCAMENTO_IMOD",
  "VL_VALOR_IMOD",
  "DT_REFERENCIA_IMOD",
  "ID_CONTRATO_CON",
  "LANCAR_SEM_CONTRATO",
  "ID_IMOVEL_IMO",
  "DT_LANCAMENTO_IMOD",
  "VALOR",
  "ST_COMPLEMENTO",
  "ID_DEBITO_IMOD",
  "ID_CREDITO_IMOD",
  "ID_FORMAPAGAMENTO_IMOD",
  "NM_PARCELAS",
  "NM_PARCELAS_FIM",
  "NM_DIAVENCIMENTO_CON",
  "DT_COMPETENCIA_IMOD",
  "ID_CONTABANCO_CB",
  "FL_COBRARTXADM_IMOD",
  "FL_REPASSAR_IMOD",
];

type Base = Omit<OperacaoCatalogo, "risco" | "destrutiva" | "idempotente">;
const padrao = (o: Base, destrutiva = false, idempotente = false): OperacaoCatalogo => ({
  ...o,
  risco: "padrao",
  destrutiva,
  idempotente,
});
const dinheiro = (o: Base, destrutiva = true, idempotente = false): OperacaoCatalogo => ({
  ...o,
  risco: "financeiro",
  destrutiva,
  idempotente,
});

export const CATALOGO: readonly OperacaoCatalogo[] = [
  // Contratos
  dinheiro(
    {
      name: "cadastrar_contrato",
      title: "Cadastrar contrato",
      resumo:
        "cadastra um contrato de locação (aluguel, taxas, vencimento, inquilinos); obtenha ID_IMOVEL_IMO em listar_imoveis e inquilinos em listar_pessoas",
      metodo: "POST",
      rota: "/contratos",
      campos: CONTRATO.filter((c) => c !== "ID_CONTRATO_CON"),
      obrigatorios: CONTRATO_OBRIG,
    },
    false,
  ),
  dinheiro(
    {
      name: "atualizar_contrato",
      title: "Atualizar contrato",
      resumo:
        "altera um contrato (lê em listar_contratos e envia todos os campos, mudando só os pedidos; para reajuste, use reajustar_contrato)",
      metodo: "PUT",
      rota: "/contratos",
      campos: CONTRATO,
      obrigatorios: ["ID_CONTRATO_CON", ...CONTRATO_OBRIG],
      mesclar: { leitura: "/contratos", campoId: "ID_CONTRATO_CON" },
    },
    true,
    true,
  ),
  padrao(
    {
      name: "atualizar_historico_contrato",
      title: "Atualizar histórico do contrato",
      resumo:
        "edita anotação existente do histórico do contrato (para criar nova, use adicionar_historico_contrato); consulte em listar_historico_contrato",
      metodo: "PUT",
      rota: "/contratos/historico",
    },
    true,
    true,
  ),
  dinheiro({
    name: "reajustar_contrato",
    title: "Aplicar reajuste no contrato",
    resumo:
      "aplica o reajuste do aluguel de um contrato (para adiar sem aplicar, use adiar_reajuste_contrato); consulte em listar_contratos",
    metodo: "POST",
    rota: "/contratos/reajustar",
  }),
  dinheiro({
    name: "adiar_reajuste_contrato",
    title: "Adiar reajuste do contrato",
    resumo:
      "adia o próximo reajuste do aluguel de um contrato (para aplicar agora, use reajustar_contrato); consulte em listar_contratos",
    metodo: "POST",
    rota: "/contratos/adiarreajuste",
  }),
  // Imóveis
  padrao({
    name: "cadastrar_imovel",
    title: "Cadastrar imóvel",
    resumo:
      "cadastra um imóvel com endereço e proprietários (para editar existente, use atualizar_imovel); obtenha proprietários em listar_pessoas",
    metodo: "POST",
    rota: "/imoveis",
    campos: IMOVEL.filter((c) => c !== "ID_IMOVEL_IMO"),
    obrigatorios: IMOVEL_OBRIG,
  }),
  padrao(
    {
      name: "atualizar_imovel",
      title: "Atualizar imóvel",
      resumo:
        "altera o cadastro de um imóvel (para ativar/inativar, use inativar_imovel ou reativar_imovel); lê em listar_imoveis e envia todos os campos",
      metodo: "PUT",
      rota: "/imoveis",
      campos: IMOVEL,
      obrigatorios: ["ID_IMOVEL_IMO", ...IMOVEL_OBRIG],
      mesclar: { leitura: "/imoveis", campoId: "ID_IMOVEL_IMO" },
    },
    true,
    true,
  ),
  padrao(
    {
      name: "inativar_imovel",
      title: "Inativar imóvel",
      resumo: "inativa um imóvel ativo (reversível com reativar_imovel); consulte o ID do imóvel em listar_imoveis",
      metodo: "POST",
      rota: "/imoveis/invalidar",
    },
    true,
    true,
  ),
  padrao(
    {
      name: "reativar_imovel",
      title: "Reativar imóvel",
      resumo:
        "reativa um imóvel previamente inativado (inversa de inativar_imovel); consulte o ID do imóvel em listar_imoveis",
      metodo: "POST",
      rota: "/imoveis/reativar",
    },
    false,
    true,
  ),
  // Encargos
  dinheiro(
    {
      name: "cadastrar_encargo_imovel",
      title: "Cadastrar encargo no imóvel",
      resumo:
        "cadastra encargo (IPTU, condomínio etc.) num imóvel (para lançar parcelas, use lancar_encargo_imovel); consulte em listar_encargos_imovel",
      metodo: "POST",
      rota: "/imoveis/encargos",
      campos: ENCARGO.filter((c) => c !== "ID_CONTRATO_CON"),
      obrigatorios: ENCARGO_OBRIG,
    },
    false,
  ),
  dinheiro(
    {
      name: "atualizar_encargo_imovel",
      title: "Atualizar encargo do imóvel",
      resumo:
        "altera um encargo do imóvel (consulte antes em listar_encargos_imovel); envie todos os campos, pois a API substitui o cadastro",
      metodo: "PUT",
      rota: "/imoveis/encargos",
      campos: ENCARGO,
      obrigatorios: ENCARGO_OBRIG,
    },
    true,
    true,
  ),
  dinheiro(
    {
      name: "lancar_encargo_imovel",
      title: "Lançar encargo (parcelas)",
      resumo:
        "lança as parcelas de um encargo no financeiro (ex.: IPTU do ano; para cadastrar o encargo base, use cadastrar_encargo_imovel)",
      metodo: "POST",
      rota: "/imoveis/putlancamentoencargo",
      campos: LANCAMENTO_ENCARGO,
      obrigatorios: [
        "ID_IMOVEL_IMOE",
        "ST_CODIGO_IIL",
        "NM_ANO_IIL",
        "VL_TOTAL_IIL",
        "DT_VENCIMENTOPRIMEIRAPACELA_IIL",
        "NM_TIPOENCARGO_IMOE",
      ],
    },
    false,
  ),
  dinheiro({
    name: "invalidar_lancamento_encargo",
    title: "Invalidar lançamento de encargo",
    resumo:
      "invalida (cancela) um lançamento de encargo já gerado (ex.: parcelas de IPTU); consulte os lançamentos em listar_lancamentos_iptu",
    metodo: "POST",
    rota: "/imoveis/invalidarlancamentoencargo",
  }),
  // Manutenções
  padrao(
    {
      name: "atualizar_historico_manutencao",
      title: "Atualizar histórico da manutenção",
      resumo:
        "registra ou edita o histórico de um chamado (para alterar status ou descrição, use atualizar_manutencao); consulte em detalhar_manutencao",
      metodo: "PUT",
      rota: "/manutencoes/historico",
    },
    true,
    true,
  ),
  padrao(
    {
      name: "vincular_fornecedor_manutencao",
      title: "Vincular fornecedor à manutenção",
      resumo:
        "vincula fornecedor (de listar_fornecedores) a chamado de manutenção (de listar_manutencoes); pode substituir vínculo anterior",
      metodo: "PUT",
      rota: "/manutencoes/fornecedores",
    },
    true,
    true,
  ),
  dinheiro(
    {
      name: "atualizar_orcamento_manutencao",
      title: "Atualizar orçamento da manutenção",
      resumo:
        "registra ou altera orçamento de manutenção (para aprovar, use aprovar_manutencao); consulte orçamentos em detalhar_manutencao",
      metodo: "PUT",
      rota: "/manutencoes/orcamentos",
    },
    true,
    true,
  ),
  dinheiro({
    name: "aprovar_manutencao",
    title: "Aprovar manutenção",
    resumo:
      "aprova o orçamento e libera a execução da manutenção (não edita valores — para alterar orçamento, use atualizar_orcamento_manutencao; após aprovar, lance o custo no financeiro com lancar_despesas_manutencao); consulte o chamado em detalhar_manutencao",
    metodo: "POST",
    rota: "/manutencoes/aprovarmanutencao",
  }),
  dinheiro({
    name: "lancar_despesas_manutencao",
    title: "Lançar despesa da manutenção",
    resumo:
      "lança no financeiro a despesa de manutenção aprovada (para despesa avulsa de contrato, use cadastrar_despesa_contrato); veja listar_manutencoes",
    metodo: "POST",
    rota: "/manutencoes/lancardespesas",
  }),
  // Vistorias
  padrao({
    name: "cadastrar_vistoria",
    title: "Cadastrar vistoria",
    resumo:
      "agenda ou registra vistoria de entrada, saída ou periódica (para modelo reutilizável, use criar_modelo_vistoria); obtenha ID_IMOVEL_IMO em listar_imoveis",
    metodo: "POST",
    rota: "/vistorias",
    campos: VISTORIA_POST,
    obrigatorios: ["ID_IMOVEL_IMO", "DT_VISTORIA_VIS", "FL_TIPO_VIS"],
  }),
  padrao(
    {
      name: "atualizar_vistoria",
      title: "Atualizar vistoria",
      resumo:
        "altera data, status, vistoriador ou observação de vistoria (para itens, use atualizar_item_vistoria); lê em listar_vistorias e envia todos os campos",
      metodo: "PUT",
      rota: "/vistorias",
      campos: VISTORIA_PUT,
      obrigatorios: ["ID_VISTORIA_VIS"],
      mesclar: { leitura: "/vistorias", campoId: "ID_VISTORIA_VIS" },
    },
    true,
    true,
  ),
  padrao({
    name: "adicionar_item_vistoria",
    title: "Adicionar item à vistoria",
    resumo:
      "adiciona item (cômodo, objeto) a uma vistoria existente (para editar item já cadastrado, use atualizar_item_vistoria); veja listar_vistorias",
    metodo: "POST",
    rota: "/vistorias/item",
  }),
  padrao(
    {
      name: "atualizar_item_vistoria",
      title: "Atualizar item da vistoria",
      resumo:
        "altera item existente de uma vistoria (para adicionar novo item, use adicionar_item_vistoria); consulte itens em detalhar_vistoria",
      metodo: "PUT",
      rota: "/vistorias/item",
    },
    true,
    true,
  ),
  padrao({
    name: "criar_modelo_vistoria",
    title: "Criar modelo de vistoria",
    resumo:
      "cria modelo reutilizável de vistoria (não agenda vistoria; para agendar, use cadastrar_vistoria); veja modelos em detalhar_vistoria",
    metodo: "POST",
    rota: "/vistorias/modelos",
  }),
  padrao(
    {
      name: "atualizar_modelo_vistoria",
      title: "Atualizar modelo de vistoria",
      resumo:
        "altera modelo existente de vistoria (para vistoria agendada, use atualizar_vistoria); consulte o ID do modelo em detalhar_vistoria",
      metodo: "PUT",
      rota: "/vistorias/modelos",
    },
    true,
    true,
  ),
  padrao({
    name: "gerar_laudo_vistoria",
    title: "Gerar laudo da vistoria",
    resumo:
      "gera o laudo final de vistoria concluída no ERP (para consultar vistorias e modelos, use listar_vistorias ou detalhar_vistoria)",
    metodo: "POST",
    rota: "/vistorias/gerarlaudo",
  }),
  padrao(
    {
      name: "atualizar_historico_vistoria",
      title: "Atualizar histórico da vistoria",
      resumo:
        "registra ou edita evento no histórico de uma vistoria existente (para alterar data, status ou vistoriador, use atualizar_vistoria); consulte eventos e IDs antes em detalhar_vistoria",
      metodo: "PUT",
      rota: "/vistorias/historico",
    },
    true,
    true,
  ),
  // Despesas de contrato
  dinheiro(
    {
      name: "cadastrar_despesa_contrato",
      title: "Cadastrar despesa de contrato",
      resumo:
        "lança despesa em contrato ocupado (para imóvel desocupado, use cadastrar_despesa_imovel_vago); consulte contratos em listar_contratos",
      metodo: "POST",
      rota: "/despesas",
      campos: DESPESA_CONTRATO_POST,
      obrigatorios: DESPESA_CONTRATO_POST_OBRIG,
    },
    false,
  ),
  dinheiro(
    {
      name: "atualizar_despesa_contrato",
      title: "Atualizar despesa de contrato",
      resumo:
        "altera lançamento inteiro de despesa de contrato (para editar só uma parcela, use atualizar_parcela_despesa); substitui o lançamento",
      metodo: "PUT",
      rota: "/despesas",
      campos: DESPESA_CONTRATO_PUT,
      obrigatorios: DESPESA_CONTRATO_PUT_OBRIG,
    },
    true,
    true,
  ),
  dinheiro({
    name: "invalidar_despesa_contrato",
    title: "Invalidar despesa de contrato",
    resumo:
      "invalida (cancela) despesa de contrato não liquidada (se já paga, use estornar_despesa_contrato); consulte em listar_despesas_contrato",
    metodo: "POST",
    rota: "/despesas/invalidar",
  }),
  dinheiro({
    name: "liquidar_despesa_contrato",
    title: "Liquidar despesa de contrato",
    resumo:
      "dá baixa (paga) em despesa inteira de contrato (para pagar uma parcela, use liquidar_parcela_despesa); consulte em listar_despesas_contrato",
    metodo: "POST",
    rota: "/despesas/liquidar",
  }),
  dinheiro({
    name: "estornar_despesa_contrato",
    title: "Estornar despesa de contrato",
    resumo:
      "estorna liquidação de despesa de contrato já paga (para cancelar despesa aberta, use invalidar_despesa_contrato); veja listar_despesas_contrato",
    metodo: "POST",
    rota: "/despesas/estornar",
  }),
  dinheiro(
    {
      name: "atualizar_parcela_despesa",
      title: "Atualizar parcela de despesa",
      resumo:
        "altera valor, vencimento ou dados de parcela específica de despesa (para editar o lançamento inteiro, use atualizar_despesa_contrato)",
      metodo: "PUT",
      rota: "/despesas/putdespesa",
    },
    true,
    true,
  ),
  dinheiro(
    {
      name: "lancar_despesa_adicional",
      title: "Lançar despesa adicional no contrato",
      resumo:
        "lança despesa adicional avulsa num contrato (para despesa principal de aluguel, use lancar_despesa_principal); consulte em listar_contratos",
      metodo: "POST",
      rota: "/despesas/postdespesa",
    },
    false,
  ),
  dinheiro({
    name: "liquidar_parcela_despesa",
    title: "Liquidar despesa específica",
    resumo:
      "dá baixa (paga) em parcela específica de despesa (para liquidar despesa inteira, use liquidar_despesa_contrato); veja listar_despesas_contrato",
    metodo: "POST",
    rota: "/despesas/liquidardespesa",
  }),
  dinheiro(
    {
      name: "lancar_despesa_principal",
      title: "Lançar despesa principal",
      resumo:
        "lança a despesa principal (aluguel) de um contrato (para despesas extras, use lancar_despesa_adicional); consulte em listar_contratos",
      metodo: "POST",
      rota: "/despesas/lancardespesaprincipal",
    },
    false,
  ),
  dinheiro({
    name: "converter_despesas_recorrentes",
    title: "Converter despesas recorrentes",
    resumo:
      "converte despesas recorrentes virtuais em lançamentos reais no financeiro (consulte despesas existentes em listar_despesas_contrato)",
    metodo: "POST",
    rota: "/despesas/converterrecorrentes",
  }),
  // Despesas de imóveis vagos
  dinheiro(
    {
      name: "cadastrar_despesa_imovel_vago",
      title: "Cadastrar despesa de imóvel vago",
      resumo:
        "lança despesa em imóvel desocupado (para imóvel com contrato ativo, use cadastrar_despesa_contrato); consulte imóveis em listar_imoveis",
      metodo: "POST",
      rota: "/imoveisdespesa",
      campos: DESPESA_VAGO_POST,
      obrigatorios: DESPESA_VAGO_POST_OBRIG,
    },
    false,
  ),
  dinheiro(
    {
      name: "atualizar_despesa_imovel_vago",
      title: "Atualizar despesa de imóvel vago",
      resumo:
        "altera despesa de imóvel desocupado (consulte antes em listar_despesas_imoveis_vagos); envie todos os campos, pois substitui o lançamento",
      metodo: "PUT",
      rota: "/imoveisdespesa",
      campos: DESPESA_VAGO_PUT,
      obrigatorios: DESPESA_VAGO_PUT_OBRIG,
    },
    true,
    true,
  ),
  dinheiro({
    name: "invalidar_despesa_imovel_vago",
    title: "Invalidar despesa de imóvel vago",
    resumo:
      "invalida (cancela) despesa de imóvel desocupado (para registrar pagamento, use pagar_despesa_imovel_vago); veja listar_despesas_imoveis_vagos",
    metodo: "POST",
    rota: "/imoveisdespesa/invalidar",
  }),
  dinheiro({
    name: "pagar_despesa_imovel_vago",
    title: "Pagar despesa de imóvel vago",
    resumo:
      "liquida (paga) despesa de imóvel desocupado (para cancelar sem pagar, use invalidar_despesa_imovel_vago); veja listar_despesas_imoveis_vagos",
    metodo: "POST",
    rota: "/imoveisdespesa/pagar",
  }),
  dinheiro({
    name: "remover_split_despesa_imovel_vago",
    title: "Remover split de despesa de imóvel vago",
    resumo:
      "remove apenas a divisão (split) de rateio de despesa de imóvel desocupado sem cancelar o lançamento (para cancelar a despesa inteira, use invalidar_despesa_imovel_vago; para editar valores, use atualizar_despesa_imovel_vago); consulte o ID em listar_despesas_imoveis_vagos",
    metodo: "POST",
    rota: "/imoveisdespesa/removersplit",
  }),
];
