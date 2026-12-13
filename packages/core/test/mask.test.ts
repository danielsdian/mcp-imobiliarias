// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
import { describe, expect, it } from "vitest";
import {
  classifyField,
  isValidCnpj,
  isValidCpf,
  MASK,
  maskDocumentsInText,
  maskSensitive,
} from "../src/mask.js";

// Números gerados apenas para teste (dígitos verificadores válidos, não pertencem a ninguém real conhecido).
const CPF = "529.982.247-25";
const CPF_RAW = "52998224725";
const CNPJ = "11.222.333/0001-81";
const CNPJ_RAW = "11222333000181";

describe("validação de documentos", () => {
  it("valida CPF e CNPJ", () => {
    expect(isValidCpf(CPF)).toBe(true);
    expect(isValidCpf("111.111.111-11")).toBe(false);
    expect(isValidCpf("19987654321")).toBe(false); // telefone celular
    expect(isValidCnpj(CNPJ)).toBe(true);
    expect(isValidCnpj("11222333000180")).toBe(false);
  });
});

describe("classificação de campos", () => {
  it.each([
    ["st_cpf_pes", "document"],
    ["st_cnpj_pes", "document"],
    ["cpfCnpj", "document"],
    ["st_rg_pes", "document"],
    ["st_agencia_pes", "bank"],
    ["st_conta_pes", "bank"],
    ["contaCorrente", "bank"],
    ["st_chavepix", "bank"],
    ["linha_digitavel", "bank"],
    ["access_token", "secret"],
    ["st_nome_pes", null],
    ["vl_aluguel_con", null],
    ["st_endereco_imo", null],
    ["st_telefone_pes", null],
    // Campos reais de /v2/financeiro/contabancos.
    ["st_agenciabanco_cb", "bank"],
    ["st_numero_agb", "bank"],
    ["st_conta_cb", "bank"],
    ["id_conta_cb", null],
    ["id_contabanco_cb", null],
    ["fl_contacorrente_cb", null],
    ["vl_saldo_conta", null],
    ["st_descricao_cb", null],
    ["st_contato_pes", null],
    // Campos reais de /imoveisdespesa (repasses).
    ["st_cpfcnpjpagadororiginal_imod", "document"],
    ["id_proprietariocredito_imod", null],
    ["st_identificador_imo", null],
    // Campos reais da API Financeiro (cobranças, clientes, fornecedores e contas a pagar).
    ["st_cgc_sac", "document"],
    ["st_rg_sac", "document"],
    ["st_cnpj_fav", "document"],
    ["st_conta_fav", "bank"],
    ["st_agenciabanco_fav", "bank"],
    ["favorecido_pix", "bank"],
    ["st_conta_mov", "bank"],
    ["st_agenciabanco_mov", "bank"],
    ["st_numerocartao_recb", "bank"],
    ["st_pixqrcode_recb", "bank"],
    ["st_tokendaconta_recb", "secret"],
    ["st_nossonumero_recb", "bank"],
    ["st_telefone_sac", null],
    ["st_email_fav", null],
    ["id_sacado_sac", null],
    ["id_forma_pag", null],
    ["st_forma_pag", null],
    ["vl_valorcreditado_calc", null],
  ])("%s -> %s", (key, expected) => {
    expect(classifyField(key)).toBe(expected);
  });
});

describe("mascaramento em texto livre", () => {
  it("mascara CPF e CNPJ formatados", () => {
    expect(maskDocumentsInText(`Inquilino CPF ${CPF}`)).toBe("Inquilino CPF ***.982.247-**");
    expect(maskDocumentsInText(`Empresa ${CNPJ}`)).toBe("Empresa **.***.333/0001-**");
  });

  it("mascara documentos sem pontuação só se o dígito verificador for válido", () => {
    expect(maskDocumentsInText(`doc ${CPF_RAW}`)).toBe("doc ***.982.247-**");
    expect(maskDocumentsInText(`doc ${CNPJ_RAW}`)).toBe("doc **.***.333/0001-**");
    expect(maskDocumentsInText("tel 19987654321")).toBe("tel 19987654321");
  });
});

describe("maskSensitive", () => {
  it("mascara recursivamente sem alterar o original", () => {
    const original = {
      data: [
        {
          id_contrato_con: 123,
          vl_aluguel_con: "2500.00",
          inquilinos: [
            {
              st_nome_pes: "Fulano de Tal",
              st_cpf_pes: CPF_RAW,
              st_telefone_pes: "19987654321",
              st_banco_pes: "Banco Exemplo",
              st_agencia_pes: "1234",
              st_conta_pes: "987654-3",
              st_observacao: `Fiador CPF ${CPF}`,
            },
          ],
          proprietario: { dadosBancarios: { conta: "123", pix: "fulano@example.com" } },
        },
      ],
    };
    const copy = structuredClone(original);
    const masked = maskSensitive(original) as typeof original;

    expect(original).toEqual(copy);
    const inq = masked.data[0].inquilinos[0];
    expect(inq.st_nome_pes).toBe("Fulano de Tal");
    expect(inq.st_cpf_pes).toBe("***.982.247-**");
    expect(inq.st_telefone_pes).toBe("19987654321");
    expect(inq.st_banco_pes).toBe("Banco Exemplo");
    expect(inq.st_agencia_pes).toBe(MASK);
    expect(inq.st_conta_pes).toBe("****-3");
    expect(inq.st_observacao).toBe("Fiador CPF ***.982.247-**");
    expect(masked.data[0].proprietario.dadosBancarios).toEqual({ conta: MASK, pix: "****om" });
    expect(masked.data[0].vl_aluguel_con).toBe("2500.00");
    expect(masked.data[0].id_contrato_con).toBe(123);
  });

  it("mascara valores numéricos em campos sensíveis", () => {
    expect(maskSensitive({ cpf: 52998224725 })).toEqual({ cpf: "***.982.247-**" });
  });

  it("preserva nulos e vazios", () => {
    expect(maskSensitive({ st_cpf_pes: null, st_conta_pes: "" })).toEqual({ st_cpf_pes: null, st_conta_pes: "" });
  });
});
