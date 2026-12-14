// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/** Fluxo de caixa: função pura sobre os lançamentos do extrato. */

import { diaDoLancamento, ehLiquidado, ehSaldoAnterior, ehTransferencia, type Registro } from "./coleta.js";
import { type Agrupamento, chavePeriodo, type Dia, r2, valorNumerico } from "./datas.js";

interface Movimento {
  entradas: number;
  saidas: number;
  transferencias: number;
  lancamentos: number;
}

const novoMovimento = (): Movimento => ({ entradas: 0, saidas: 0, transferencias: 0, lancamentos: 0 });

function somar(mov: Movimento, item: Registro) {
  const valor = valorNumerico(item.vl_valor_mov);
  if (ehTransferencia(item)) mov.transferencias += valor;
  else if (valor >= 0) mov.entradas += valor;
  else mov.saidas += -valor;
  mov.lancamentos++;
}

const liquidoDe = (m: Movimento) => m.entradas - m.saidas + m.transferencias;

function arredondar(m: Movimento) {
  return {
    entradas: r2(m.entradas),
    saidas: r2(m.saidas),
    transferencias: r2(m.transferencias),
    liquido: r2(liquidoDe(m)),
    lancamentos: m.lancamentos,
  };
}

export interface FluxoOpcoes {
  inicio: Dia;
  fim: Dia;
  agrupamento: Agrupamento;
  saldoInicial?: number;
}

/** Função pura: agrupa os lançamentos do caixa por período e por conta bancária. */
export function calcularFluxoCaixa(lancamentos: Registro[], opts: FluxoOpcoes) {
  const porPeriodo = new Map<string, Movimento>();
  const porConta = new Map<string, Movimento & { conta?: string }>();
  const total = novoMovimento();
  const previstos = novoMovimento();
  let foraDoPeriodo = 0;

  for (const item of lancamentos) {
    if (ehSaldoAnterior(item)) continue;
    const dia = diaDoLancamento(item);
    if (!dia || dia < opts.inicio || dia > opts.fim) {
      foraDoPeriodo++;
      continue;
    }
    if (!ehLiquidado(item)) {
      somar(previstos, item);
      continue;
    }
    const chave = chavePeriodo(dia, opts.agrupamento);
    if (!porPeriodo.has(chave)) porPeriodo.set(chave, novoMovimento());
    somar(porPeriodo.get(chave)!, item);

    const idConta = String(item.id_conta_cb ?? "?");
    if (!porConta.has(idConta))
      porConta.set(idConta, { ...novoMovimento(), conta: item.st_descricao_cb as string | undefined });
    somar(porConta.get(idConta)!, item);
    somar(total, item);
  }

  let saldo = opts.saldoInicial;
  const periodos = [...porPeriodo.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([periodo, mov]) => {
      if (saldo !== undefined) saldo += liquidoDe(mov);
      return { periodo, ...arredondar(mov), ...(saldo !== undefined ? { saldoFinal: r2(saldo) } : {}) };
    });

  return {
    periodo: { inicio: opts.inicio, fim: opts.fim },
    agrupamento: opts.agrupamento,
    ...(opts.saldoInicial !== undefined ? { saldoInicial: r2(opts.saldoInicial) } : {}),
    totais: {
      ...arredondar(total),
      ...(opts.saldoInicial !== undefined ? { saldoFinal: r2(opts.saldoInicial + liquidoDe(total)) } : {}),
    },
    periodos,
    porConta: [...porConta.entries()]
      .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
      .map(([idConta, mov]) => ({ idConta, conta: mov.conta, ...arredondar(mov) })),
    ...(previstos.lancamentos > 0 ? { naoLiquidados: arredondar(previstos) } : {}),
    ...(foraDoPeriodo > 0 ? { ignoradosForaDoPeriodo: foraDoPeriodo } : {}),
  };
}
