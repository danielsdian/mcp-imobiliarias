// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/** Definição das ferramentas calcular_dre e calcular_fluxo_caixa (várias chamadas GET cada). */

import type { ToolDefinition } from "@mcp-imobiliarias/core/tool.js";
import { z } from "zod";
import type { SuperlogicaClient } from "../client.js";
import {
  buscarCaixa,
  buscarPaginas,
  type Coleta,
  diaDoLancamento,
  ehLiquidado,
  ehTransferencia,
  type Registro,
} from "./coleta.js";
import {
  type Agrupamento,
  DIA_MS,
  type Dia,
  diaDaApi,
  diaDaEntrada,
  diaParaApi,
  somarMeses,
  valorNumerico,
} from "./datas.js";
import { apropriacoesDe, camposDe, carregarPlano, type LancamentoDre, montarDre } from "./dre.js";
import { calcularFluxoCaixa } from "./fluxo.js";

const MAX_DIAS = 366;

const data = (desc: string) =>
  z
    .string()
    .regex(/^\d{2}\/\d{2}\/\d{4}$|^\d{4}-\d{2}-\d{2}$/, "Use DD/MM/AAAA ou AAAA-MM-DD")
    .describe(`${desc} DD/MM/AAAA ou AAAA-MM-DD.`);

function periodo(args: Registro): { inicio: Dia; fim: Dia } {
  const inicio = diaDaEntrada(args.dataInicio as string);
  const fim = diaDaEntrada(args.dataFim as string);
  if (fim < inicio) throw new Error("dataFim é anterior a dataInicio.");
  const dias = (Date.parse(fim) - Date.parse(inicio)) / DIA_MS + 1;
  if (dias > MAX_DIAS) throw new Error(`Período de ${dias} dias: o máximo é ${MAX_DIAS}. Divida a consulta.`);
  return { inicio, fim };
}

const PAGINAS = { itensPorPagina: 200, maxPaginas: 25 };

async function lancamentosPorCompetencia(client: SuperlogicaClient, inicio: Dia, fim: Dia, coleta: Coleta) {
  const lancamentos: Array<LancamentoDre & { origem: Registro }> = [];
  let transferencias = 0;

  // Receitas: cobranças emitidas com competência no período. A API filtra por vencimento, que costuma
  // vir depois da competência, então a busca vai até dois meses após o fim e o filtro é feito aqui.
  const vistasCobranca = new Set<string>();
  for (const status of ["pendentes", "liquidadas"]) {
    const itens = await buscarPaginas(
      client,
      "/cobranca",
      { status, dtInicio: diaParaApi(inicio), dtFim: diaParaApi(somarMeses(fim, 2)), exibirComposicaoDosBoletos: 1 },
      coleta,
      { ...PAGINAS, itensPorPagina: 50, idCampo: "id_recebimento_recb" },
    );
    for (const item of itens) {
      const id = String(item.id_recebimento_recb ?? "");
      if (id !== "" && vistasCobranca.has(id)) continue;
      vistasCobranca.add(id);
      const dia = diaDaApi(item.dt_competencia_recb) ?? diaDaApi(item.dt_vencimento_recb);
      if (!dia || dia < inicio || dia > fim) continue;
      const valor = valorNumerico(item.vl_emitido_recb ?? item.vl_total_recb);
      if (valor === 0) continue;
      lancamentos.push({ valor, apropriacoes: apropriacoesDe(item, valor), origem: item });
    }
  }

  // Despesas: contas a pagar com vencimento no período. /despesas filtra por flstatus (0 = todas) e
  // ignora "status"; só pagina quando "pagina" vai na consulta, o que buscarPaginas sempre faz.
  const vistasDespesa = new Set<string>();
  {
    const itens = await buscarPaginas(
      client,
      "/despesas",
      { flstatus: 0, dtInicio: diaParaApi(inicio), dtFim: diaParaApi(fim), comApropriacoes: 1 },
      coleta,
      { ...PAGINAS, idCampo: "id_contabanco_mov" },
    );
    for (const item of itens) {
      const id = String(item.id_contabanco_mov ?? "");
      if (id !== "" && vistasDespesa.has(id)) continue;
      vistasDespesa.add(id);
      if (ehTransferencia(item)) {
        transferencias++;
        continue;
      }
      const dia = diaDaApi(item.dt_vencimento_mov);
      if (dia && (dia < inicio || dia > fim)) continue;
      const bruto = valorNumerico(item.vl_valor_mov);
      // Conta a pagar é saída: garante o sinal negativo mesmo se a API mandar o valor positivo.
      const valor = -Math.abs(bruto);
      if (valor === 0) continue;
      lancamentos.push({ valor, apropriacoes: apropriacoesDe(item, valor), origem: item });
    }
  }
  return { lancamentos, transferencias };
}

async function lancamentosPorCaixa(
  client: SuperlogicaClient,
  inicio: Dia,
  fim: Dia,
  idConta: number | undefined,
  coleta: Coleta,
) {
  const { lancamentos: brutos } = await buscarCaixa(client, inicio, fim, { idConta, comApropriacoes: 1 }, coleta);
  const lancamentos: Array<LancamentoDre & { origem: Registro }> = [];
  let transferencias = 0;
  let naoLiquidados = 0;
  for (const item of brutos) {
    if (ehTransferencia(item)) {
      transferencias++;
      continue;
    }
    if (!ehLiquidado(item)) {
      naoLiquidados++;
      continue;
    }
    const dia = diaDoLancamento(item);
    if (dia && (dia < inicio || dia > fim)) continue;
    const valor = valorNumerico(item.vl_valor_mov);
    if (valor === 0) continue;
    lancamentos.push({ valor, apropriacoes: apropriacoesDe(item, valor), origem: item });
  }
  return { lancamentos, transferencias, naoLiquidados };
}

const registro = z.record(z.string(), z.unknown());

export function relatorioTools(client: SuperlogicaClient): ToolDefinition[] {
  return [
    {
      name: "calcular_dre",
      title: "Calcular DRE do período",
      description:
        "Calcula o DRE de até 366 dias por plano de contas, com totais, resultado, margem e diagnóstico. regime=caixa (padrão) usa os liquidados, inclui o aluguel a repassar e aceita idConta; competencia usa cobranças e contas a pagar do período. nivel agrupa pelo nível do plano (2 junta em 2.1, 2.2); sem idPlano, vale o plano que mais casa. Não serve para saldo atual (consultar_saldo_caixa), evolução do caixa (calcular_fluxo_caixa) nem títulos avulsos.",
      inputShape: {
        dataInicio: data("Início."),
        dataFim: data("Fim."),
        regime: z.enum(["caixa", "competencia"]).optional().describe("Padrão: caixa."),
        nivel: z.number().int().min(1).max(6).optional().describe("Nível do plano para agrupar (padrão 2, como 2.1)."),
        idPlano: z.number().int().positive().optional().describe("ID do plano (padrão: o que mais casa)."),
        idConta: z.number().int().positive().optional().describe("ID da conta (só regime caixa)."),
      },
      outputShape: {
        periodo: z.looseObject({ inicio: z.string(), fim: z.string() }),
        regime: z.enum(["caixa", "competencia"]),
        plano: z
          .looseObject({ id: z.union([z.number(), z.string()]), nome: z.string().nullable().optional() })
          .optional(),
        nivel: z.number(),
        receitas: registro.optional(),
        despesas: registro.optional(),
        resultado: z.number(),
        margem: z.union([z.number(), z.string()]).nullable().optional(),
        diagnostico: registro.optional(),
        observacoes: z.array(z.string()).optional(),
      },
      run: async (args) => {
        const { inicio, fim } = periodo(args);
        const regime = (args.regime as "caixa" | "competencia" | undefined) ?? "caixa";
        const nivel = (args.nivel as number | undefined) ?? 2;
        const coleta: Coleta = { chamadas: 0, avisos: [] };

        const fonte =
          regime === "caixa"
            ? await lancamentosPorCaixa(client, inicio, fim, args.idConta as number | undefined, coleta)
            : await lancamentosPorCompetencia(client, inicio, fim, coleta);

        const codigos = new Set<string>();
        for (const l of fonte.lancamentos) for (const ap of l.apropriacoes) if (ap.codigo) codigos.add(ap.codigo);
        const plano = await carregarPlano(client, args.idPlano as number | undefined, codigos, coleta);
        const dre = montarDre(fonte.lancamentos, plano.contas, nivel);

        const semCategoria = fonte.lancamentos.find((l) => l.apropriacoes.every((ap) => !ap.codigo));
        const observacoes = [...coleta.avisos];
        if (dre.contagem.lancamentos > 0 && dre.contagem.comCategoria === 0) {
          observacoes.push(
            "Nenhum lançamento veio com categoria do plano de contas: o DRE mostra só o total de entradas e saídas. " +
              "Os nomes de campos em diagnostico.camposDeUmLancamentoSemCategoria ajudam a ajustar o conector.",
          );
        }
        if (regime === "competencia") {
          observacoes.push(
            "Competência aproximada: receitas pelas cobranças emitidas (valor emitido, sem multa e juros) e despesas " +
              "pelas contas a pagar com vencimento no período.",
          );
        }

        return {
          periodo: { inicio, fim },
          regime,
          plano: plano.id ? { id: plano.id, nome: plano.nome } : undefined,
          nivel,
          receitas: dre.receitas,
          despesas: dre.despesas,
          resultado: dre.resultado,
          margem: dre.margem,
          diagnostico: {
            ...dre.contagem,
            transferenciasIgnoradas: fonte.transferencias,
            ...("naoLiquidados" in fonte ? { naoLiquidadosIgnorados: fonte.naoLiquidados } : {}),
            chamadasAPI: coleta.chamadas,
            ...(semCategoria && dre.contagem.semCategoria > 0
              ? { camposDeUmLancamentoSemCategoria: camposDe(semCategoria.origem) }
              : {}),
          },
          observacoes,
        };
      },
    },
    {
      name: "calcular_fluxo_caixa",
      title: "Fluxo de caixa do período",
      description:
        "Calcula o fluxo de caixa realizado de um período de até 366 dias: entradas, saídas, transferências e saldos por mês, semana ou dia, total por conta e não liquidados à parte. Período maior, ou por dia acima de 93 dias, devolve erro. Por categoria: calcular_dre; lançamentos: consultar_extrato_caixa.",
      inputShape: {
        dataInicio: data("Início."),
        dataFim: data("Fim."),
        agruparPor: z.enum(["mes", "semana", "dia"]).optional().describe("Padrão: mes."),
        idConta: z.number().int().positive().optional().describe("ID da conta (padrão: todas)."),
      },
      outputShape: {
        periodo: z.looseObject({ inicio: z.string(), fim: z.string() }).optional(),
        agruparPor: z.enum(["mes", "semana", "dia"]).optional(),
        saldoInicial: z.number().optional(),
        saldoFinal: z.number().optional(),
        entradas: z.number().optional(),
        saidas: z.number().optional(),
        transferencias: z.number().optional(),
        periodos: z.array(registro).optional(),
        porConta: z.array(registro).optional(),
        naoLiquidados: registro.optional(),
        chamadasAPI: z.number(),
        observacoes: z.array(z.string()).optional(),
      },
      run: async (args) => {
        const { inicio, fim } = periodo(args);
        const agrupamento = (args.agruparPor as Agrupamento | undefined) ?? "mes";
        if (agrupamento === "dia" && (Date.parse(fim) - Date.parse(inicio)) / DIA_MS > 92) {
          throw new Error("Agrupamento por dia vale para até 93 dias. Use semana ou mes para períodos maiores.");
        }
        const coleta: Coleta = { chamadas: 0, avisos: [] };
        const { lancamentos, saldoInicial } = await buscarCaixa(
          client,
          inicio,
          fim,
          { idConta: args.idConta as number | undefined },
          coleta,
        );
        const fluxo = calcularFluxoCaixa(lancamentos, { inicio, fim, agrupamento, saldoInicial });
        const observacoes = [...coleta.avisos];
        if (saldoInicial === undefined) {
          observacoes.push("A API não trouxe o saldo anterior: os saldos finais não foram calculados.");
        }
        return { ...fluxo, chamadasAPI: coleta.chamadas, observacoes };
      },
    },
  ];
}

/** Nomes das ferramentas deste arquivo (para os testes e a documentação). */
export const RELATORIO_TOOL_NAMES = ["calcular_dre", "calcular_fluxo_caixa"] as const;
