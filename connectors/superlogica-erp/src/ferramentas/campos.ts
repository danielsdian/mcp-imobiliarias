// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/** Colunas principais devolvidas por padrão (completo=true traz o resto). */

/** Campos de pessoa devolvidos por padrão: cada cadastro completo tem cerca de 7 KB. */
export const CAMPOS_PRINCIPAIS_PESSOA = [
  "id_pessoa_pes",
  "id_sacado_sac",
  "st_nome_pes",
  "st_fantasia_pes",
  "st_telefone_pes",
  "st_celular_pes",
  "st_email_pes",
  "st_cpf_pes",
  "st_cnpj_pes",
  "st_cidade_pes",
  "st_estado_pes",
];

/** Campos de manutenção devolvidos por padrão (o resto é endereço completo, cartório e HTML). */
export const CAMPOS_PRINCIPAIS_MANUTENCAO = [
  "id_manutencao_man",
  "st_identificador_man",
  "id_imovel_imo",
  "st_identificador_imo",
  "st_endereco_imo",
  "st_numero_imo",
  "st_complemento_imo",
  "st_bairro_imo",
  "id_contrato_con",
  "id_proprietario_imo",
  "id_locatario_imo",
  "st_descricao_man",
  "st_categoria",
  "fl_prioridade_man",
  "fl_situacao_man",
  "fl_desativada_man",
  "dt_criacao_man",
  "dt_atualizacao_man",
  "nm_arquivos",
];

/** Campos de pagamento que nunca saem nas cobranças do financeiro, nem com completo=true. */
export const CAMPOS_DE_PAGAMENTO = /token|cartao|publickey|privatekey|pix|qrcode/i;

/** Colunas principais de uma cobrança do financeiro (cada uma tem 182 campos e cerca de 6,5 KB). */
export const CAMPOS_PRINCIPAIS_COBRANCA_FINANCEIRO = [
  "id_recebimento_recb",
  "id_sacado_sac",
  "st_nome_sac",
  "st_cgc_sac",
  "dt_vencimento_recb",
  "dt_liquidacao_recb",
  "dt_recebimento_recb",
  "dt_previsaocredito_recb",
  "vl_emitido_recb",
  "vl_total_recb",
  "vl_valorcreditado_calc",
  "fl_status_recb",
  "st_label_recb",
  "id_forma_pag",
  "id_conta_cb",
  "st_descricao_cb",
  "link_2via",
];

/** Colunas principais de uma conta a pagar (/despesas do financeiro). */
export const CAMPOS_PRINCIPAIS_CONTA_A_PAGAR = [
  "id_contabanco_mov",
  "id_favorecido_fav",
  "fornecedor_formatado",
  "dt_vencimento_mov",
  "dt_liquidacao_mov",
  "vl_valor_mov",
  "fl_status_mov",
  "st_historico_mov",
  "st_label_mov",
  "st_forma_pag",
  "id_conta_cb",
  "fl_periodicidade_mov",
  "nm_recbpendente_mov",
];

export const CAMPOS_PRINCIPAIS_FORNECEDOR = [
  "id_favorecido_fav",
  "st_nome_fav",
  "st_fantasia_fav",
  "st_cnpj_fav",
  "st_cidade_fav",
  "st_telefone_fav",
  "st_email_fav",
  "fl_inativo_fav",
  "id_forma_pag",
];

/** Clientes do financeiro (sacados). Telefone e e-mail ficam visíveis, como nas pessoas do ERP. */
export const CAMPOS_PRINCIPAIS_CLIENTE = [
  "id_sacado_sac",
  "st_nome_sac",
  "st_nomeref_sac",
  "st_cgc_sac",
  "st_telefone_sac",
  "st_email_sac",
  "st_diavencimento_sac",
  "st_nomestatus_sac",
  "st_cidade_sac",
];

export const CAMPOS_PRINCIPAIS_NOTA_FISCAL = [
  "id_nota_not",
  "nm_nfse_not",
  "st_numero_not",
  "dt_emissao_not",
  "vl_valor_not",
  "vl_totalservicos_not",
  "fl_status_not",
  "st_urlnfse_not",
  "id_recebimento_recb",
  "id_sacado_sac",
  "st_nome_sac",
];

export const CAMPOS_PRINCIPAIS_COMPOSICAO = [
  "id_composicao_comp",
  "id_sacado_sac",
  "st_nome_sac",
  "st_descricao_prd",
  "st_valor_comp",
  "st_mesano_comp",
  "dt_vencimentocalculado_comp",
  "fl_status_comp",
];
