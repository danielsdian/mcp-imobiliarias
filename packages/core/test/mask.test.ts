// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
import { describe, expect, it } from "vitest";
import { classifyField, isValidCnpj, isValidCpf, MASK, maskDocumentsInText, maskSensitive } from "../src/mask.js";

// Números gerados apenas para teste (dígitos verificadores válidos, não pertencem a ninguém real conhecido).
const CPF = "529.982.247-25";
const CPF_RAW = "52998224725";
const CNPJ = "11.222.333/0001-81";
const CNPJ_RAW = "11222333000181";
// Exemplo oficial do CNPJ alfanumérico (Receita Federal).
const CNPJ_ALFA = "12.ABC.345/01DE-35";
const CNPJ_ALFA_RAW = "12ABC34501DE35";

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
    // Logins de portais da Scaza (prefeitura, concessionária, condomínio) e campos vizinhos.
    ["login1", "secret"],
    ["login4", "secret"],
    ["login1Descricao", null],
    ["login2Obrigatorio", null],
    ["idConta", null],
    ["contaId", "bank"],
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

describe("código de unidade consumidora de energia", () => {
  // Fictícios. O final do primeiro não é um CPF válido; o do segundo é o CPF de teste.
  const CODIGO = "4.001.234.567-89";
  const CODIGO_COM_DV = `1.${CPF}`;

  it("não mascara o código no campo do imóvel, mesmo que o final pareça um CPF válido", () => {
    expect(maskSensitive({ st_codenergia_imo: CODIGO })).toEqual({ st_codenergia_imo: CODIGO });
    expect(maskSensitive({ st_codenergia_imo: CODIGO_COM_DV })).toEqual({ st_codenergia_imo: CODIGO_COM_DV });
  });

  it("não mascara o código citado em texto livre", () => {
    expect(maskDocumentsInText(`UC ${CODIGO} da CPFL`)).toBe(`UC ${CODIGO} da CPFL`);
  });

  it("continua mascarando CPF válido colado a ponto ou item de lista", () => {
    expect(maskDocumentsInText(`CPF no.${CPF}`)).toBe("CPF no.***.982.247-**");
    expect(maskDocumentsInText(`lista 1.${CPF}`)).toBe("lista 1.***.982.247-**");
    expect(maskSensitive({ st_cpf_pes: CODIGO_COM_DV })).toEqual({ st_cpf_pes: MASK });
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

describe("casos de borda da máscara", () => {
  it("ignora __proto__, constructor e prototype sem poluir protótipos", () => {
    const malicioso = JSON.parse(
      '{"__proto__":{"polluido":true},"constructor":{"prototype":{"x":1}},"prototype":1,"nome":"ok"}',
    );
    const out = maskSensitive(malicioso) as Record<string, unknown>;
    expect(out).toEqual({ nome: "ok" });
    expect(Object.getPrototypeOf(out)).toBe(Object.prototype);
    expect(({} as Record<string, unknown>).polluido).toBeUndefined();
    expect(Object.hasOwn(out, "__proto__")).toBe(false);
  });

  it("ignora essas chaves também em níveis aninhados e dentro de listas", () => {
    const dado = JSON.parse('{"a":[{"__proto__":{"p":1},"id_x":1}],"b":{"c":{"constructor":"x","d":2}}}');
    expect(maskSensitive(dado)).toEqual({ a: [{ id_x: 1 }], b: { c: { d: 2 } } });
  });

  it("classifica chaves em caixa mista e com acento", () => {
    expect(classifyField("ST_CPF_PES")).toBe("document");
    expect(classifyField("contaCorrente")).toBe("bank");
    expect(classifyField("AgênciaBanco")).toBe("bank");
    expect(classifyField("Senha")).toBe("secret");
    expect(classifyField("ApiKey")).toBe("secret");
  });

  it("esconde os logins de portais da Scaza mesmo numéricos", () => {
    expect(maskSensitive({ login1: "8435343", login2: 99, login3: "", login1Descricao: "Matrícula" })).toEqual({
      login1: MASK,
      login2: MASK,
      login3: "",
      login1Descricao: "Matrícula",
    });
  });

  it("mascara objetos aninhados herdando o tipo do campo pai", () => {
    const out = maskSensitive({ dados: { conta: { numero: "123456789", banco: { agencia: "0001" } } } }) as {
      dados: { conta: { numero: string; banco: { agencia: string } } };
    };
    expect(out.dados.conta.numero).toBe("****89");
    expect(out.dados.conta.banco.agencia).toBe(MASK);
  });

  it.each(["id_conta_cb", "fl_cpf", "dt_cnpj", "vl_conta", "ID_CONTA_CB"])(
    "prefixo protegido %s não é mascarado, mesmo com valor de 11 dígitos",
    (chave) => {
      const out = maskSensitive({ [chave]: 12345678901 }) as Record<string, unknown>;
      expect(out[chave]).toBe(12345678901);
      const texto = maskSensitive({ [chave]: "12345678901" }) as Record<string, unknown>;
      // 12345678901 não é um CPF válido: o conteúdo também passa intacto.
      expect(texto[chave]).toBe("12345678901");
    },
  );

  it("campo de documento numérico com 11 dígitos é mascarado como CPF", () => {
    const out = maskSensitive({ st_cpf_pes: 52998224725 }) as Record<string, unknown>;
    expect(out.st_cpf_pes).toBe("***.982.247-**");
  });

  it("não vaza o segredo em campo numérico nem em objeto dentro de campo secreto", () => {
    expect(maskSensitive({ token: 123456 })).toEqual({ token: MASK });
    expect(maskSensitive({ senha: { atual: "x", nova: "y" } })).toEqual({ senha: { atual: MASK, nova: MASK } });
  });
});

describe("CNPJ alfanumérico", () => {
  it("valida pelo dígito verificador, com o valor ASCII - 48 de cada caractere", () => {
    expect(isValidCnpj(CNPJ_ALFA)).toBe(true);
    expect(isValidCnpj(CNPJ_ALFA_RAW)).toBe(true);
    expect(isValidCnpj("12ABC34501DE36")).toBe(false);
    expect(isValidCnpj("12ABC34501DE3")).toBe(false);
  });

  it("mascara em texto livre, formatado ou não", () => {
    expect(maskDocumentsInText(`CNPJ ${CNPJ_ALFA} do locador`)).toBe("CNPJ **.***.345/01DE-** do locador");
    expect(maskDocumentsInText(`doc ${CNPJ_ALFA_RAW}.`)).toBe("doc **.***.345/01DE-**.");
  });

  it("não mascara texto que só parece com um CNPJ (dígito verificador não confere)", () => {
    expect(maskDocumentsInText("pedido 12ABC34501DE36")).toBe("pedido 12ABC34501DE36");
  });

  it("mascara em campo de documento, sem expor o valor inteiro", () => {
    expect(maskSensitive({ st_cnpj_pes: CNPJ_ALFA })).toEqual({ st_cnpj_pes: "**.***.345/01DE-**" });
    expect(maskSensitive({ st_cnpj_pes: "valor qualquer" })).toEqual({ st_cnpj_pes: "[OCULTO]" });
  });

  it("continua mascarando o CNPJ numérico", () => {
    expect(maskDocumentsInText(`${CNPJ} e ${CNPJ_RAW}`)).toBe("**.***.333/0001-** e **.***.333/0001-**");
  });
});
