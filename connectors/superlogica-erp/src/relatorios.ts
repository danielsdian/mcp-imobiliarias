// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Relatórios calculados pelo conector: DRE (Demonstrativo de Receitas e Despesas) e fluxo de caixa.
 *
 * O relatório 111A da API Financeiro (o DRE da Superlógica) volta vazio, então o conector monta o
 * resultado a partir dos lançamentos: o extrato do caixa (/caixa) no regime de caixa, e as cobranças
 * (/cobranca) e contas a pagar (/despesas) no regime de competência, cruzados com o plano de contas
 * (/planocontas). Tudo por GET em rotas fixas; nada é guardado entre chamadas.
 *
 * A categoria de cada lançamento vem das apropriações (comApropriacoes=1). O formato delas não está
 * documentado: o leitor abaixo procura st_conta_cont em qualquer nível do lançamento e devolve um
 * diagnóstico com os nomes dos campos quando não encontra nada, para ajustar com dados reais.
 */

import { z } from "zod";
import type { ToolDefinition } from "@mcp-imobiliarias/core/tool.js";
import type { FinanceiroPath, QueryParams, SuperlogicaClient } from "./client.js";

type Registro = Record<string, unknown>;

// ---------------------------------------------------------------------------
// Datas e valores
// ---------------------------------------------------------------------------

/** Data no calendário, sem fuso: AAAA-MM-DD. */
export type Dia = string;

const DIA_MS = 86_400_000;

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

function somarDias(dia: Dia, dias: number): Dia {
  return new Date(Date.parse(`${dia}T00:00:00Z`) + dias * DIA_MS).toISOString().slice(0, 10);
}

function fimDoMes(dia: Dia): Dia {
  const [a, m] = dia.split("-").map(Number);
  return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
}

function somarMeses(dia: Dia, meses: number): Dia {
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

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Chave do período: mês (AAAA-MM), semana (segunda-feira, AAAA-MM-DD) ou dia. */
export function chavePeriodo(dia: Dia, agrupamento: Agrupamento): string {
  if (agrupamento === "mes") return dia.slice(0, 7);
  if (agrupamento === "dia") return dia;
  const diaDaSemana = new Date(`${dia}T00:00:00Z`).getUTCDay(); // 0 = domingo
  return somarDias(dia, -((diaDaSemana + 6) % 7));
}

// ---------------------------------------------------------------------------
// Leitura das listas da API
// ---------------------------------------------------------------------------

function lista(data: unknown): Registro[] {
  const arr = Array.isArray(data)
    ? data
    : data !== null && typeof data === "object" && Array.isArray((data as { data?: unknown }).data)
      ? (data as { data: unknown[] }).data
      : [];
  return arr.filter((x): x is Registro => x !== null && typeof x === "object" && !Array.isArray(x));
}

interface Coleta {
  chamadas: number;
  avisos: string[];
}

/**
 * Busca todas as páginas de uma rota que pagina. Para quando a página vem incompleta, quando a API
 * repete a primeira página (sinal de que ignora a paginação, como /despesas) ou no limite de páginas.
 */
async function buscarPaginas(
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

/** Busca o extrato do caixa mês a mês (/caixa ignora a paginação e devolve o período inteiro). */
async function buscarCaixa(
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
      await client.getFinanceiro("/caixa", { dtInicio: diaParaApi(de), dtFim: diaParaApi(ate), flcreditodebito: 0, ...extra }),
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
function ehSaldoAnterior(item: Registro): boolean {
  return (
    String(item.fl_status_mov) === "-1" ||
    (String(item.id_contabanco_mov ?? "0") === "0" && /saldo anterior/i.test(String(item.st_historico_mov ?? "")))
  );
}

const ehTransferencia = (item: Registro) => String(item.fl_transferencia_trans ?? "0") === "1";
const ehLiquidado = (item: Registro) => String(item.fl_status_mov ?? "") === "1";

/** Dia em que o lançamento entra no fluxo: liquidação; se ainda não liquidado, vencimento. */
function diaDoLancamento(item: Registro): Dia | undefined {
  return (
    (ehLiquidado(item) ? diaDaApi(item.dt_liquidacao_mov) : undefined) ??
    diaDaApi(item.dt_vencimento_mov) ??
    diaDaApi(item.dt_ordenacao)
  );
}

// ---------------------------------------------------------------------------
// Fluxo de caixa
// ---------------------------------------------------------------------------

export type Agrupamento = "mes" | "semana" | "dia";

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
    if (!porConta.has(idConta)) porConta.set(idConta, { ...novoMovimento(), conta: item.st_descricao_cb as string | undefined });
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

// ---------------------------------------------------------------------------
// DRE
// ---------------------------------------------------------------------------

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
async function carregarPlano(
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
function camposDe(item: Registro): string[] {
  return Object.entries(item)
    .map(([k, v]) => (v !== null && typeof v === "object" ? `${k}{}` : k))
    .sort();
}

// ---------------------------------------------------------------------------
// Ferramentas
// ---------------------------------------------------------------------------

const MAX_DIAS = 366;

const data = (desc: string) =>
  z
    .string()
    .regex(/^\d{2}\/\d{2}\/\d{4}$|^\d{4}-\d{2}-\d{2}$/, "Use DD/MM/AAAA ou AAAA-MM-DD")
    .describe(`${desc} Formato DD/MM/AAAA ou AAAA-MM-DD.`);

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

  // Despesas: contas a pagar com vencimento no período. /despesas ignora a paginação; os dois status
  // são buscados separadamente e os repetidos descartados pelo ID.
  const vistasDespesa = new Set<string>();
  for (const status of ["pendentes", "liquidadas"]) {
    const itens = await buscarPaginas(
      client,
      "/despesas",
      { status, dtInicio: diaParaApi(inicio), dtFim: diaParaApi(fim), comApropriacoes: 1 },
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

export function relatorioTools(client: SuperlogicaClient): ToolDefinition[] {
  return [
    {
      name: "calcular_dre",
      title: "Calcular DRE do período",
      description:
        "Calcula o DRE (Demonstrativo de Receitas e Despesas) de um período, somando os lançamentos por conta do " +
        "plano de contas, já que o relatório da Superlógica não sai pela API. Regime 'caixa' (padrão) usa o que " +
        "foi liquidado no extrato do caixa; 'competencia' usa as cobranças emitidas (pela data de competência) e " +
        "as contas a pagar (pelo vencimento). Devolve receitas e despesas por conta, totais, resultado e margem, " +
        "e um diagnóstico de quantos lançamentos ficaram sem categoria. Atenção: o caixa da imobiliária inclui " +
        "dinheiro de terceiros (aluguel recebido e repassado aos proprietários); veja as contas de repasse antes " +
        "de tirar conclusões sobre o resultado. Período máximo: 366 dias.",
      inputShape: {
        dataInicio: data("Início do período."),
        dataFim: data("Fim do período."),
        regime: z
          .enum(["caixa", "competencia"])
          .optional()
          .describe("caixa (padrão): pelo pagamento/recebimento. competencia: pela competência/vencimento."),
        nivel: z
          .number()
          .int()
          .min(1)
          .max(6)
          .optional()
          .describe("Nível do plano de contas para agrupar (1 = grupos, como 1 e 2; padrão 2, como 2.1)."),
        idPlano: z
          .number()
          .int()
          .positive()
          .optional()
          .describe("ID do plano de contas (de listar_plano_de_contas). Padrão: o que mais casa com os lançamentos."),
        idConta: z
          .number()
          .int()
          .positive()
          .optional()
          .describe("Só no regime de caixa: ID da conta bancária (de listar_contas_bancarias)."),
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
        "Calcula o fluxo de caixa realizado de um período a partir do extrato do caixa: entradas, saídas, " +
        "transferências entre contas e resultado líquido por mês, semana ou dia, com saldo inicial e saldo final " +
        "de cada período, e o total por conta bancária. Lançamentos ainda não liquidados aparecem à parte " +
        "(naoLiquidados). Use idConta para uma conta só. Período máximo: 366 dias.",
      inputShape: {
        dataInicio: data("Início do período."),
        dataFim: data("Fim do período."),
        agruparPor: z.enum(["mes", "semana", "dia"]).optional().describe("Agrupamento (padrão: mes). Semana começa na segunda."),
        idConta: z
          .number()
          .int()
          .positive()
          .optional()
          .describe("ID da conta bancária (de listar_contas_bancarias). Sem ele, todas as contas."),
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
