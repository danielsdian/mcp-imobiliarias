// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/** DRE: leitura das apropriações, montagem por conta do plano e escolha do plano de contas. */

import type { SuperlogicaClient } from "../client.js";
import { type Coleta, lista, type Registro } from "./coleta.js";
import { r2, valorNumerico } from "./datas.js";

export interface ContaPlano {
  codigo: string;
  descricao?: string;
}

/** Contas de um plano (/planocontas?id=N): código (st_conta_cont) e descrição. */
export function contasDoPlano(data: unknown): Map<string, ContaPlano> {
  const mapa = new Map<string, ContaPlano>();
  for (const item of lista(data)) {
    const codigo = textoLimpo(item.st_conta_cont);
    if (!codigo) continue;
    mapa.set(codigo, { codigo, descricao: textoLimpo(item.st_descricao_cont) });
  }
  return mapa;
}

function textoLimpo(v: unknown): string | undefined {
  if (typeof v === "number") return String(v);
  if (typeof v !== "string") return undefined;
  const s = v.trim();
  return s === "" ? undefined : s;
}

/** Uma parte do valor de um lançamento atribuída a uma categoria do plano. */
export interface Apropriacao {
  codigo?: string;
  descricao?: string;
  valor: number;
}

const CAMPO_CODIGO = /^st_conta_cont$|^st_contacontabil|^st_conta_categoria|^st_codigo_cont$/;
const CAMPO_DESCRICAO = /^st_descricao_cont$|^st_nome_cont$|^st_categoria/;
const CAMPO_VALOR = /^vl_valor|^st_valor|^vl_/;

/**
 * Lê as categorias de um lançamento. Procura, em listas ou objetos aninhados (apropriações,
 * composição do boleto), itens com o código da conta (st_conta_cont) e um valor. Se não houver,
 * usa st_conta_cont do próprio lançamento com o valor inteiro. O que não for apropriado fica sem código.
 */
export function apropriacoesDe(item: Registro, valorTotal: number): Apropriacao[] {
  const partes: Apropriacao[] = [];
  const sinal = valorTotal < 0 ? -1 : 1;

  const visitar = (valor: unknown, profundidade: number) => {
    if (profundidade > 3 || valor === null || typeof valor !== "object") return;
    const filhos = Array.isArray(valor) ? valor : Object.values(valor as Registro);
    for (const filho of filhos) {
      if (filho === null || typeof filho !== "object" || Array.isArray(filho)) {
        if (Array.isArray(filho)) visitar(filho, profundidade + 1);
        continue;
      }
      const reg = filho as Registro;
      const campoCodigo = Object.keys(reg).find((k) => CAMPO_CODIGO.test(k));
      const campoValor = Object.keys(reg).find((k) => CAMPO_VALOR.test(k) && valorNumerico(reg[k]) !== 0);
      if (campoCodigo && textoLimpo(reg[campoCodigo]) && campoValor) {
        const campoDescricao = Object.keys(reg).find((k) => CAMPO_DESCRICAO.test(k));
        partes.push({
          codigo: textoLimpo(reg[campoCodigo]),
          descricao: campoDescricao ? textoLimpo(reg[campoDescricao]) : undefined,
          // Apropriações costumam vir positivas mesmo em débitos: o sinal é o do lançamento.
          valor: sinal * Math.abs(valorNumerico(reg[campoValor])),
        });
      } else {
        visitar(reg, profundidade + 1);
      }
    }
  };
  for (const v of Object.values(item)) visitar(v, 0);

  if (partes.length === 0) {
    const codigo = textoLimpo(item.st_conta_cont);
    if (codigo) return [{ codigo, descricao: textoLimpo(item.st_descricao_cont), valor: valorTotal }];
    return [{ valor: valorTotal }];
  }
  const resto = valorTotal - partes.reduce((s, p) => s + p.valor, 0);
  if (Math.abs(resto) >= 0.01) partes.push({ valor: resto });
  return partes;
}

/** Código no nível pedido: "2.1.3" no nível 2 vira "2.1". */
export function codigoNoNivel(codigo: string, nivel: number): string {
  return codigo.split(".").slice(0, nivel).join(".");
}

export interface LancamentoDre {
  valor: number;
  apropriacoes: Apropriacao[];
}

interface LinhaDre {
  codigo?: string;
  descricao: string;
  valor: number;
  lancamentos: number;
}

const SEM_CATEGORIA = "Sem categoria";

/** Função pura: soma os lançamentos por conta do plano e separa receitas de despesas pelo sinal. */
export function montarDre(lancamentos: LancamentoDre[], plano: Map<string, ContaPlano>, nivel: number) {
  const linhas = new Map<string, LinhaDre & { contados: Set<number> }>();
  let comCategoria = 0;
  let semCategoria = 0;

  lancamentos.forEach((lanc, indice) => {
    let algumaCategoria = false;
    for (const ap of lanc.apropriacoes) {
      const codigo = ap.codigo ? codigoNoNivel(ap.codigo, nivel) : undefined;
      if (codigo) algumaCategoria = true;
      // Sem categoria, entradas e saídas ficam em linhas separadas para não se anularem.
      const chave = codigo ?? `${SEM_CATEGORIA}|${ap.valor >= 0 ? "+" : "-"}`;
      if (!linhas.has(chave)) {
        const descricao = codigo
          ? (plano.get(codigo)?.descricao ?? (codigo === ap.codigo ? ap.descricao : undefined) ?? codigo)
          : SEM_CATEGORIA;
        linhas.set(chave, { codigo, descricao, valor: 0, lancamentos: 0, contados: new Set() });
      }
      const linha = linhas.get(chave)!;
      linha.valor += ap.valor;
      if (!linha.contados.has(indice)) {
        linha.contados.add(indice);
        linha.lancamentos++;
      }
    }
    if (algumaCategoria) comCategoria++;
    else semCategoria++;
  });

  // Contas do plano pela ordem do código; "Sem categoria" por último.
  const ordenar = (a: LinhaDre, b: LinhaDre) =>
    a.codigo === undefined || b.codigo === undefined
      ? Number(a.codigo === undefined) - Number(b.codigo === undefined)
      : a.codigo.localeCompare(b.codigo, undefined, { numeric: true });
  const formatar = (l: LinhaDre, sinal: number) => ({
    ...(l.codigo ? { codigo: l.codigo } : {}),
    descricao: l.descricao,
    valor: r2(sinal * l.valor),
    lancamentos: l.lancamentos,
  });
  const todas = [...linhas.values()].filter((l) => Math.abs(l.valor) >= 0.005).sort(ordenar);
  const receitas = todas.filter((l) => l.valor > 0).map((l) => formatar(l, 1));
  const despesas = todas.filter((l) => l.valor < 0).map((l) => formatar(l, -1));
  const totalReceitas = r2(receitas.reduce((s, l) => s + l.valor, 0));
  const totalDespesas = r2(despesas.reduce((s, l) => s + l.valor, 0));

  return {
    receitas: { total: totalReceitas, contas: receitas },
    despesas: { total: totalDespesas, contas: despesas },
    resultado: r2(totalReceitas - totalDespesas),
    margem: totalReceitas > 0 ? `${((100 * (totalReceitas - totalDespesas)) / totalReceitas).toFixed(1)}%` : undefined,
    contagem: { lancamentos: lancamentos.length, comCategoria, semCategoria },
  };
}

/** Escolhe o plano de contas que mais casa com os códigos encontrados nos lançamentos. */
export async function carregarPlano(
  client: SuperlogicaClient,
  idPlano: number | undefined,
  codigos: Set<string>,
  coleta: Coleta,
): Promise<{ id?: string; nome?: string; contas: Map<string, ContaPlano> }> {
  let candidatos: Array<{ id: string; nome?: string }>;
  if (idPlano !== undefined) {
    candidatos = [{ id: String(idPlano) }];
  } else {
    coleta.chamadas++;
    candidatos = lista(await client.getFinanceiro("/planocontas", {}))
      .map((p) => ({ id: String(p.id_planoconta_plc ?? ""), nome: textoLimpo(p.st_nome_plc) }))
      .filter((p) => p.id !== "")
      .slice(0, 5);
  }
  let melhor: { id?: string; nome?: string; contas: Map<string, ContaPlano>; acertos: number } = {
    contas: new Map(),
    acertos: -1,
  };
  for (const c of candidatos) {
    coleta.chamadas++;
    const contas = contasDoPlano(await client.getFinanceiro("/planocontas", { id: c.id }));
    const acertos = [...codigos].filter((codigo) => contas.has(codigo)).length;
    if (acertos > melhor.acertos) melhor = { ...c, contas, acertos };
  }
  if (candidatos.length > 1) {
    coleta.avisos.push(
      `Há ${candidatos.length} planos de contas; foi usado o ${melhor.id} (${melhor.nome ?? "sem nome"}), o que mais casa com as categorias dos lançamentos. Para outro, informe idPlano.`,
    );
  }
  return { id: melhor.id, nome: melhor.nome, contas: melhor.contas };
}

/** Nomes de campos (nunca valores) de um lançamento sem categoria, para ajustar o leitor com dados reais. */
export function camposDe(item: Registro): string[] {
  return Object.entries(item)
    .map(([k, v]) => (v !== null && typeof v === "object" ? `${k}{}` : k))
    .sort((a, b) => a.localeCompare(b));
}
