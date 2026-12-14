// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/** Leitura das listas da API e coleta paginada (só GET, pelo cliente de leitura). */

import type { FinanceiroPath, QueryParams, SuperlogicaClient } from "../client.js";
import { type Dia, diaDaApi, diaParaApi, fatiasMensais, valorNumerico } from "./datas.js";

export type Registro = Record<string, unknown>;

export function lista(data: unknown): Registro[] {
  const arr = Array.isArray(data)
    ? data
    : data !== null && typeof data === "object" && Array.isArray((data as { data?: unknown }).data)
      ? (data as { data: unknown[] }).data
      : [];
  return arr.filter((x): x is Registro => x !== null && typeof x === "object" && !Array.isArray(x));
}

export interface Coleta {
  chamadas: number;
  avisos: string[];
}

/**
 * Busca todas as páginas de uma rota que pagina. Para quando a página vem incompleta, quando a API
 * repete a primeira página (sinal de que ignora a paginação, como /despesas) ou no limite de páginas.
 */
export async function buscarPaginas(
  client: SuperlogicaClient,
  path: FinanceiroPath,
  params: QueryParams,
  coleta: Coleta,
  opts: { itensPorPagina: number; maxPaginas: number; idCampo: string },
): Promise<Registro[]> {
  const todos: Registro[] = [];
  let primeiroId: unknown;
  for (let pagina = 1; pagina <= opts.maxPaginas; pagina++) {
    coleta.chamadas++;
    const itens = lista(await client.getFinanceiro(path, { ...params, pagina, itensPorPagina: opts.itensPorPagina }));
    if (itens.length === 0) break;
    if (pagina === 1) primeiroId = itens[0][opts.idCampo];
    else if (primeiroId !== undefined && itens[0][opts.idCampo] === primeiroId) break;
    todos.push(...itens);
    if (itens.length < opts.itensPorPagina) break;
    if (pagina === opts.maxPaginas) {
      coleta.avisos.push(
        `${path}: parou em ${opts.maxPaginas} páginas de ${opts.itensPorPagina} itens; o total pode estar incompleto. Use um período menor.`,
      );
    }
  }
  return todos;
}

export async function buscarCaixa(
  client: SuperlogicaClient,
  inicio: Dia,
  fim: Dia,
  extra: QueryParams,
  coleta: Coleta,
): Promise<{ lancamentos: Registro[]; saldoInicial?: number }> {
  const lancamentos: Registro[] = [];
  let saldoInicial: number | undefined;
  const vistos = new Set<string>();
  for (const [i, [de, ate]] of fatiasMensais(inicio, fim).entries()) {
    coleta.chamadas++;
    const itens = lista(
      await client.getFinanceiro("/caixa", {
        dtInicio: diaParaApi(de),
        dtFim: diaParaApi(ate),
        flcreditodebito: 0,
        ...extra,
      }),
    );
    for (const item of itens) {
      if (ehSaldoAnterior(item)) {
        if (i === 0 && item.saldo !== undefined) saldoInicial = valorNumerico(item.saldo);
        continue;
      }
      // Um lançamento pode aparecer em duas fatias se a API filtrar por outra data: conta uma vez só.
      const id = String(item.id_contabanco_mov ?? "");
      if (id !== "" && id !== "0") {
        const chave = `${id}|${String(item.id_conta_cb ?? "")}`;
        if (vistos.has(chave)) continue;
        vistos.add(chave);
      }
      lancamentos.push(item);
    }
  }
  return { lancamentos, saldoInicial };
}

/** Linha "Saldo anterior" que abre o extrato (status -1, sem ID de lançamento). */
export function ehSaldoAnterior(item: Registro): boolean {
  return (
    String(item.fl_status_mov) === "-1" ||
    (String(item.id_contabanco_mov ?? "0") === "0" && /saldo anterior/i.test(String(item.st_historico_mov ?? "")))
  );
}

export const ehTransferencia = (item: Registro) => String(item.fl_transferencia_trans ?? "0") === "1";
export const ehLiquidado = (item: Registro) => String(item.fl_status_mov ?? "") === "1";

export function diaDoLancamento(item: Registro): Dia | undefined {
  return (
    (ehLiquidado(item) ? diaDaApi(item.dt_liquidacao_mov) : undefined) ??
    diaDaApi(item.dt_vencimento_mov) ??
    diaDaApi(item.dt_ordenacao)
  );
}
