// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/** Datas (calendário sem fuso) e valores numéricos dos relatórios calculados. */

/** Data no calendário, sem fuso: AAAA-MM-DD. */
export type Dia = string;


export const DIA_MS = 86_400_000;

/** Aceita DD/MM/AAAA ou AAAA-MM-DD (entrada das ferramentas). */
export function diaDaEntrada(value: string): Dia {
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (iso) return validarDia(`${iso[1]}-${iso[2]}-${iso[3]}`, value);
  const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  if (br) return validarDia(`${br[3]}-${br[2]}-${br[1]}`, value);
  throw new Error(`Data inválida: ${value}. Use DD/MM/AAAA ou AAAA-MM-DD.`);
}

function validarDia(dia: Dia, original: string): Dia {
  const d = new Date(`${dia}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== dia) {
    throw new Error(`Data inválida: ${original}.`);
  }
  return dia;
}

/** Datas que a API devolve: MM/DD/AAAA, às vezes com hora. */
export function diaDaApi(value: unknown): Dia | undefined {
  if (typeof value !== "string") return undefined;
  const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(value.trim());
  if (!m) return undefined;
  return `${m[3]}-${m[1]}-${m[2]}`;
}

/** AAAA-MM-DD para o MM/DD/AAAA que a API exige. */
export function diaParaApi(dia: Dia): string {
  const [a, m, d] = dia.split("-");
  return `${m}/${d}/${a}`;
}

export function somarDias(dia: Dia, dias: number): Dia {
  return new Date(Date.parse(`${dia}T00:00:00Z`) + dias * DIA_MS).toISOString().slice(0, 10);
}

function fimDoMes(dia: Dia): Dia {
  const [a, m] = dia.split("-").map(Number);
  return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
}

export function somarMeses(dia: Dia, meses: number): Dia {
  const [a, m, d] = dia.split("-").map(Number);
  const alvo = new Date(Date.UTC(a, m - 1 + meses, 1));
  const ultimo = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
  alvo.setUTCDate(Math.min(d, ultimo));
  return alvo.toISOString().slice(0, 10);
}

/** Divide o período em fatias de um mês do calendário (a API devolve o mês inteiro de uma vez). */
export function fatiasMensais(inicio: Dia, fim: Dia): Array<[Dia, Dia]> {
  const fatias: Array<[Dia, Dia]> = [];
  let atual = inicio;
  while (atual <= fim) {
    const fimFatia = fimDoMes(atual) < fim ? fimDoMes(atual) : fim;
    fatias.push([atual, fimFatia]);
    atual = somarDias(fimFatia, 1);
  }
  return fatias;
}

/** Valores da API vêm como texto ("-1983.43"); aceita também o formato brasileiro ("1.234,56"). */
export function valorNumerico(value: unknown): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value !== "string" || value.trim() === "") return 0;
  let s = value.trim();
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

export const r2 = (n: number) => Math.round(n * 100) / 100;

export type Agrupamento = "mes" | "semana" | "dia";

/** Chave do período: mês (AAAA-MM), semana (segunda-feira, AAAA-MM-DD) ou dia. */
export function chavePeriodo(dia: Dia, agrupamento: Agrupamento): string {
  if (agrupamento === "mes") return dia.slice(0, 7);
  if (agrupamento === "dia") return dia;
  const diaDaSemana = new Date(`${dia}T00:00:00Z`).getUTCDay(); // 0 = domingo
  return somarDias(dia, -((diaDaSemana + 6) % 7));
}
