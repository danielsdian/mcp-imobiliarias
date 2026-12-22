// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Ferramentas de ESCRITA do ERP. Só são registradas quando SUPERLOGICA_ESCRITA está ligada.
 *
 * Todas funcionam em duas etapas:
 * 1. Sem confirmar: valida, monta o corpo exato que seria enviado (e, numa atualização, lê o
 *    registro atual para mostrar antes e depois) e devolve uma prévia com idPrevia. Nada é gravado.
 * 2. Com confirmar=true e o idPrevia: monta o corpo de novo, confere que é idêntico ao da prévia
 *    (se o registro mudou no ERP nesse meio tempo, recusa) e só então grava.
 *
 * Três operações têm ferramenta própria, com campos amigáveis (histórico de contrato e chamados de
 * manutenção). As demais rotas POST/PUT da API vêm do catálogo (catalogo.ts), com o corpo em `campos`.
 * As financeiras exigem SUPERLOGICA_ESCRITA_FINANCEIRA=1, respeitam um teto de valor e avisam na prévia.
 * Não há DELETE.
 */

import type { ToolAnnotations, ToolDefinition } from "@mcp-imobiliarias/core/tool.js";
import { z } from "zod";
import type { SuperlogicaClient } from "../client.js";
import { toSuperlogicaDate } from "../tools.js";
import { Auditoria, resumirCorpo } from "./auditoria.js";
import { CATALOGO, type OperacaoCatalogo } from "./catalogo.js";
import type { CorpoEscrita, MetodoEscrita, SuperlogicaEscritaClient, ValorEscrita } from "./cliente.js";
import type { EscritaConfig } from "./config.js";
import { ErroPrevia, hashCorpo, Previas } from "./previa.js";

const id = (desc: string) => z.number().int().positive().describe(desc);
const texto = (desc: string, max: number) => z.string().trim().min(3).max(max).describe(desc);
const data = (desc: string) =>
  z
    .string()
    .regex(/^\d{2}\/\d{2}\/\d{4}$|^\d{4}-\d{2}-\d{2}$/, "Use DD/MM/AAAA ou AAAA-MM-DD")
    .describe(desc);
const hora = (desc: string) =>
  z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM")
    .describe(desc);
const codigo = (desc: string, max: number) => z.number().int().min(0).max(max).describe(desc);

/** Campos de confirmação, comuns a todas as ferramentas de escrita. */
const confirmacao = {
  confirmar: z.boolean().optional().describe("Só após o 'sim' do usuário à prévia."),
  idPrevia: z.string().max(80).optional().describe("Da prévia; exigido com confirmar."),
};

const PROXIMO_PASSO = "Nada gravado. Mostre ao usuário; com o 'sim' dele, repita com confirmar=true e idPrevia.";
const SUFIXO_ESCRITA = " Sem confirmar gera prévia; grave só com confirmar=true e idPrevia após 'sim' do usuário.";

const ADITIVA: ToolAnnotations = { readOnlyHint: false, destructiveHint: false, idempotentHint: false };
/** Atualizar substitui valores existentes: destrutiva, mas repetir o mesmo PUT dá o mesmo resultado. */
const SUBSTITUI: ToolAnnotations = { readOnlyHint: false, destructiveHint: true, idempotentHint: true };

interface Montagem {
  corpo: CorpoEscrita;
  /** Valores atuais dos campos que mudam (só em atualizações). */
  antes?: CorpoEscrita;
}

interface Contexto {
  leitura: SuperlogicaClient;
}

interface OperacaoSpec {
  name: string;
  title: string;
  description: string;
  annotations: ToolAnnotations;
  metodo: MetodoEscrita;
  rota: string;
  /** Mexe com dinheiro ou desfaz lançamentos: teto de valor e aviso na prévia. */
  financeira?: boolean;
  inputShape: z.ZodRawShape;
  montar: (args: Record<string, unknown>, ctx: Contexto) => Promise<Montagem>;
}

/** Remove campos indefinidos; números ficam números, o resto vira texto. */
function limpar(campos: Record<string, unknown>): CorpoEscrita {
  const out: CorpoEscrita = {};
  for (const [k, v] of Object.entries(campos)) {
    if (v === undefined || v === null || v === "") continue;
    out[k] = typeof v === "number" ? v : String(v);
  }
  return out;
}

/** Campos do chamado de manutenção aceitos pela API (ManutencoesPutRequest), na grafia da spec. */
const CAMPOS_MANUTENCAO = [
  "ID_MANUTENCAO_MAN",
  "ID_CONTRATO_CON",
  "ID_IMOVEL_IMO",
  "ID_PROPRIETARIO_IMO",
  "ID_LOCATARIO_IMO",
  "ST_DESCRICAO_MAN",
  "ST_IDENTIFICADOR_MAN",
  "FL_SOLICITANTE_MAN",
  "FL_PRIORIDADE_MAN",
  "FL_SITUACAO_MAN",
  "FL_CATEGORIA_MAN",
  "DT_CRIACAO_MAN",
  "DT_PREVISAOENTREGA_MAN",
  "DT_HORAPREVISAOENTREGA_MAN",
] as const;

/** Na spec, estes campos são inteiros; os demais, texto. */
const INTEIROS = new Set(["ID_MANUTENCAO_MAN", "FL_SOLICITANTE_MAN", "FL_SITUACAO_MAN"]);

function tipar(campos: Record<string, unknown>): CorpoEscrita {
  const out = limpar(campos);
  for (const [k, v] of Object.entries(out)) out[k] = INTEIROS.has(k) ? Number(v) : String(v);
  return out;
}

function lista(data: unknown): unknown[] {
  if (Array.isArray(data)) return data;
  if (data !== null && typeof data === "object" && Array.isArray((data as { data?: unknown }).data)) {
    return (data as { data: unknown[] }).data;
  }
  return [];
}

/** Lê o chamado atual. A rota ignora o filtro de ID, então filtra aqui (como listar_manutencoes). */
async function lerManutencao(leitura: SuperlogicaClient, idManutencao: number): Promise<Record<string, unknown>> {
  const resposta = await leitura.get("/manutencoes", { id: idManutencao, pagina: 1, itensPorPagina: 500 });
  const achado = lista(resposta).find(
    (m) =>
      m !== null &&
      typeof m === "object" &&
      String((m as Record<string, unknown>).id_manutencao_man) === String(idManutencao),
  );
  if (!achado) throw new Error(`Manutenção ${idManutencao} não encontrada. Confira o ID com listar_manutencoes.`);
  return achado as Record<string, unknown>;
}

const OPERACOES: OperacaoSpec[] = [
  {
    name: "adicionar_historico_contrato",
    title: "Adicionar histórico ao contrato (escrita)",
    description:
      "Adiciona nova anotação ao histórico de um contrato (para editar existente, use atualizar_historico_contrato; consulte antes em listar_historico_contrato) sem incluir CPF, RG ou dados bancários. Sem confirmar gera prévia; grave só com confirmar=true e idPrevia após 'sim' do usuário.",
    annotations: ADITIVA,
    metodo: "POST",
    rota: "/contratos/historico",
    inputShape: {
      idContrato: id("ID do contrato (id_contrato_con, de listar_contratos)."),
      texto: texto("Texto da anotação, como deve aparecer no histórico do contrato.", 2000),
      ...confirmacao,
    },
    montar: async (a) => ({ corpo: limpar({ ID_CONTRATO_CON: a.idContrato, ST_TEXTO_HCO: a.texto }) }),
  },
  {
    name: "cadastrar_manutencao",
    title: "Cadastrar chamado de manutenção (escrita)",
    description:
      "Abre um chamado de manutenção com dados validados (consulte códigos existentes em listar_manutencoes com completo=true; para editar chamado aberto, use atualizar_manutencao). Sem confirmar gera prévia; grave só com confirmar=true e idPrevia após 'sim' do usuário.",
    annotations: ADITIVA,
    metodo: "POST",
    rota: "/manutencoes",
    inputShape: {
      idContrato: id("id_contrato_con."),
      descricao: texto("Descrição do problema ou serviço.", 4000),
      idImovel: id("id_imovel_imo.").optional(),
      idProprietario: id("id_proprietario_imo.").optional(),
      idInquilino: id("id_locatario_imo.").optional(),
      solicitante: codigo(
        "Código de quem solicitou (fl_solicitante_man). Padrão: 1, o usado nos chamados existentes.",
        9,
      ).optional(),
      prioridade: codigo("Código da prioridade (fl_prioridade_man), ex.: 1 a 3.", 9).optional(),
      situacao: codigo("Código da situação (fl_situacao_man).", 20).optional(),
      categoria: z.number().int().positive().max(9999).optional().describe("Código da categoria (fl_categoria_man)."),
      dataCriacao: data("Data de abertura do chamado (padrão da API: hoje).").optional(),
      previsaoEntrega: data("Previsão de conclusão.").optional(),
      horaPrevisaoEntrega: hora("Hora prevista de conclusão, HH:MM.").optional(),
      ...confirmacao,
    },
    montar: async (a) => ({
      corpo: tipar({
        ID_CONTRATO_CON: a.idContrato,
        ST_DESCRICAO_MAN: a.descricao,
        FL_SOLICITANTE_MAN: a.solicitante ?? 1,
        ID_IMOVEL_IMO: a.idImovel,
        ID_PROPRIETARIO_IMO: a.idProprietario,
        ID_LOCATARIO_IMO: a.idInquilino,
        FL_PRIORIDADE_MAN: a.prioridade,
        FL_SITUACAO_MAN: a.situacao,
        FL_CATEGORIA_MAN: a.categoria,
        DT_CRIACAO_MAN: toSuperlogicaDate(a.dataCriacao),
        DT_PREVISAOENTREGA_MAN: toSuperlogicaDate(a.previsaoEntrega),
        DT_HORAPREVISAOENTREGA_MAN: a.horaPrevisaoEntrega,
      }),
    }),
  },
  {
    name: "atualizar_manutencao",
    title: "Atualizar chamado de manutenção (escrita)",
    description:
      "Altera situação, prioridade, categoria, previsão ou descrição de um chamado mantendo os demais campos (obtenha idManutencao em listar_manutencoes; para abrir novo chamado, use cadastrar_manutencao). Sem confirmar gera prévia; grave só com confirmar=true e idPrevia após 'sim' do usuário.",
    annotations: SUBSTITUI,
    metodo: "PUT",
    rota: "/manutencoes",
    inputShape: {
      idManutencao: id("ID do chamado (id_manutencao_man, de listar_manutencoes)."),
      descricao: texto("Nova descrição, que SUBSTITUI a atual. Prefira acrescentarDescricao.", 4000).optional(),
      acrescentarDescricao: texto(
        "Linha acrescentada ao fim da descrição atual (ex.: andamento do serviço).",
        1000,
      ).optional(),
      prioridade: codigo("Novo código de prioridade (fl_prioridade_man).", 9).optional(),
      situacao: codigo("Novo código de situação (fl_situacao_man).", 20).optional(),
      categoria: z
        .number()
        .int()
        .positive()
        .max(9999)
        .optional()
        .describe("Novo código de categoria (fl_categoria_man)."),
      previsaoEntrega: data("Nova previsão de conclusão.").optional(),
      horaPrevisaoEntrega: hora("Nova hora prevista, HH:MM.").optional(),
      ...confirmacao,
    },
    montar: async (a, ctx) => {
      if (a.descricao !== undefined && a.acrescentarDescricao !== undefined) {
        throw new Error("Use descricao (substituir) ou acrescentarDescricao (acrescentar), não os dois.");
      }
      const mudancas: Record<string, unknown> = {
        FL_PRIORIDADE_MAN: a.prioridade,
        FL_SITUACAO_MAN: a.situacao,
        FL_CATEGORIA_MAN: a.categoria,
        DT_PREVISAOENTREGA_MAN: toSuperlogicaDate(a.previsaoEntrega),
        DT_HORAPREVISAOENTREGA_MAN: a.horaPrevisaoEntrega,
      };
      const atual = await lerManutencao(ctx.leitura, a.idManutencao as number);
      const descricaoAtual = String(atual.st_descricao_man ?? "");
      if (a.descricao !== undefined) mudancas.ST_DESCRICAO_MAN = a.descricao;
      if (a.acrescentarDescricao !== undefined) {
        mudancas.ST_DESCRICAO_MAN =
          descricaoAtual.trimEnd() === ""
            ? a.acrescentarDescricao
            : `${descricaoAtual.trimEnd()}\n${a.acrescentarDescricao}`;
      }
      for (const k of Object.keys(mudancas)) if (mudancas[k] === undefined) delete mudancas[k];
      if (Object.keys(mudancas).length === 0) {
        throw new Error("Nada para atualizar: informe ao menos um campo a mudar.");
      }

      const base: Record<string, unknown> = {};
      for (const campo of CAMPOS_MANUTENCAO) base[campo] = atual[campo.toLowerCase()];
      const antes = tipar(base);
      const corpo = tipar({ ...base, ...mudancas });
      const mudou: CorpoEscrita = {};
      for (const k of Object.keys(corpo)) if (String(antes[k] ?? "") !== String(corpo[k])) mudou[k] = antes[k] ?? "";
      if (Object.keys(mudou).length === 0) throw new Error("Os valores pedidos já são os atuais: nada para gravar.");
      return { corpo, antes: mudou };
    },
  },
];

/** Nome de campo no padrão da Superlógica (ex.: ID_LANCAMENTO_IMOD, VALOR, idContrato). */
const NOME_CAMPO = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
const valorSimples = z.union([z.string().max(5000), z.number().finite(), z.boolean()]);
const valorCampo = z.union([valorSimples, z.array(z.record(z.string().regex(NOME_CAMPO), valorSimples)).max(50)]);
/**
 * Validação completa de `campos`. Fica fora do esquema publicado: o esquema detalhado custaria
 * cerca de 600 caracteres por ferramenta no contexto do modelo.
 */
const camposValidos = z
  .record(z.string().regex(NOME_CAMPO, "Nome de campo inválido"), valorCampo)
  .refine((c) => Object.keys(c).length >= 1 && Object.keys(c).length <= 80, "Informe de 1 a 80 campos.");

function shapeCatalogo(op: OperacaoCatalogo): z.ZodRawShape {
  const ajuda = op.campos
    ? `Aceitos (*obrigatório): ${op.campos.map((c) => (op.obrigatorios?.includes(c) ? `${c}*` : c)).join(", ")}.`
    : "Corpo não documentado: nomes da Superlógica (ex.: ID_LANCAMENTO_IMOD).";
  return {
    campos: z.record(z.string(), z.unknown()).describe(`Corpo da API. ${ajuda}`),
    ...confirmacao,
  };
}

/**
 * Valor em formato brasileiro ("1.850,00", "1850,5") vira o decimal com ponto que a API exige
 * ("1850.00"). Sem vírgula, o texto vai como veio: "1.850" pode ser mil e oitocentos ou 1,85.
 */
export function decimalDaApi(valor: string): string {
  const v = valor.trim();
  if (/^-?\d{1,3}(\.\d{3})+,\d+$|^-?\d+,\d+$/.test(v)) return v.replace(/\./g, "").replace(",", ".");
  return valor;
}

/** Datas informadas pelo usuário viram MM/DD/AAAA; valores, decimal com ponto; booleanos viram 0/1. */
function normalizarCampos(campos: Record<string, unknown>): CorpoEscrita {
  const valor = (k: string, v: unknown): ValorEscrita => {
    if (typeof v === "boolean") return v ? 1 : 0;
    if (typeof v === "string" && /^(DT_|VENCIMENTO)/i.test(k) && /^\d{2}\/\d{2}\/\d{4}$|^\d{4}-\d{2}-\d{2}$/.test(v)) {
      return toSuperlogicaDate(v) as string;
    }
    if (typeof v === "string" && /^(VL_|VALOR$)/i.test(k)) return decimalDaApi(v);
    return v as ValorEscrita;
  };
  const out: CorpoEscrita = {};
  for (const [k, v] of Object.entries(campos)) {
    out[k] = Array.isArray(v)
      ? v.map((item) =>
          Object.fromEntries(Object.entries(item as Record<string, unknown>).map(([ik, iv]) => [ik, valor(ik, iv)])),
        )
      : valor(k, v);
  }
  return out;
}

function deCatalogo(op: OperacaoCatalogo): OperacaoSpec {
  const financeira = op.risco === "financeiro";
  const aviso = financeira ? "DINHEIRO: " : "";
  const notaCampos = op.campos ? "" : " Chaves da Superlógica (ex.: ID_LANCAMENTO_IMOD).";
  return {
    name: op.name,
    title: `${op.title} (escrita)`,
    description: `${aviso}${op.resumo.charAt(0).toUpperCase()}${op.resumo.slice(1)}.${notaCampos}${SUFIXO_ESCRITA}`,
    annotations: { readOnlyHint: false, destructiveHint: op.destrutiva, idempotentHint: op.idempotente },
    metodo: op.metodo,
    rota: op.rota,
    financeira,
    inputShape: shapeCatalogo(op),
    montar: async (a, ctx) => {
      const validos = camposValidos.safeParse(a.campos);
      if (!validos.success)
        throw new Error(
          `campos inválidos: ${validos.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`,
        );
      const campos = normalizarCampos(validos.data);
      if (op.campos) {
        const fora = Object.keys(campos).filter((k) => !op.campos!.includes(k));
        if (fora.length)
          throw new Error(
            `Campos não aceitos por ${op.metodo} ${op.rota}: ${fora.join(", ")}. Aceitos: ${op.campos.join(", ")}.`,
          );
      }
      let corpo = campos;
      let antes: CorpoEscrita | undefined;
      if (op.mesclar) {
        const id = campos[op.mesclar.campoId];
        if (id === undefined || !/^\d+$/.test(String(id)))
          throw new Error(`Informe ${op.mesclar.campoId} (número) em campos.`);
        const atual = await lerRegistro(ctx.leitura, op.mesclar.leitura, op.mesclar.campoId.toLowerCase(), String(id));
        const base: CorpoEscrita = {};
        for (const campo of op.campos ?? []) {
          const v = atual[campo.toLowerCase()];
          if (v !== undefined && v !== null && v !== "" && typeof v !== "object")
            base[campo] = typeof v === "number" ? v : String(v);
        }
        corpo = { ...base, ...campos };
        antes = {};
        for (const k of Object.keys(campos)) {
          const igual = Array.isArray(corpo[k]) ? false : String(base[k] ?? "") === String(corpo[k]);
          if (!igual) antes[k] = base[k] ?? "";
        }
        if (Object.keys(antes).length === 0) throw new Error("Os valores pedidos já são os atuais: nada para gravar.");
      }
      const faltando = (op.obrigatorios ?? []).filter((k) => corpo[k] === undefined || corpo[k] === "");
      if (faltando.length)
        throw new Error(`Faltam campos obrigatórios para ${op.metodo} ${op.rota}: ${faltando.join(", ")}.`);
      return { corpo, antes };
    },
  };
}

/** Lê um registro por ID e confere o ID (algumas rotas ignoram o filtro). */
async function lerRegistro(
  leitura: SuperlogicaClient,
  rota: "/contratos" | "/imoveis" | "/vistorias",
  campoId: string,
  id: string,
) {
  const resposta = await leitura.get(rota, { id });
  const achado = lista(resposta).find(
    (r) => r !== null && typeof r === "object" && String((r as Record<string, unknown>)[campoId]) === id,
  );
  if (!achado) throw new Error(`Registro ${id} não encontrado em ${rota}. Confira o ID com a ferramenta de leitura.`);
  return achado as Record<string, unknown>;
}

/** Valores monetários (VL_*, VALOR) acima do teto configurado. */
export function valoresAcimaDoTeto(corpo: CorpoEscrita, teto: number): string[] {
  const acima: string[] = [];
  const conferir = (k: string, v: unknown) => {
    if (!/^(VL_|VALOR$)/i.test(k)) return;
    const n =
      typeof v === "number" ? v : Number(String(v).includes(",") ? String(v).replace(/\./g, "").replace(",", ".") : v);
    if (Number.isFinite(n) && Math.abs(n) > teto) acima.push(`${k}=${v}`);
  };
  for (const [k, v] of Object.entries(corpo)) {
    if (Array.isArray(v)) {
      for (const item of v) {
        for (const [ik, iv] of Object.entries(item)) conferir(ik, iv);
      }
    } else conferir(k, v);
  }
  return acima;
}

/** A API pode responder HTTP 200 com status de erro no corpo ({ status: "500", msg }). */
export function erroNoCorpo(resposta: unknown): string | undefined {
  const itens = [resposta, ...lista(resposta)];
  for (const item of itens) {
    if (item === null || typeof item !== "object") continue;
    const { status, msg } = item as { status?: unknown; msg?: unknown };
    const n = Number(status);
    if (Number.isFinite(n) && n >= 400) return `status ${n}${msg ? `: ${String(msg).slice(0, 300)}` : ""}`;
  }
  return undefined;
}

/** Nomes das ferramentas de escrita, para documentação e testes. */
export const FERRAMENTAS_ESCRITA = [...OPERACOES.map((o) => o.name), ...CATALOGO.map((o) => o.name)];

const TODAS: OperacaoSpec[] = [...OPERACOES, ...CATALOGO.map(deCatalogo)];

export interface DependenciasEscrita {
  config: EscritaConfig;
  leitura: SuperlogicaClient;
  escrita: SuperlogicaEscritaClient;
  auditoria?: Auditoria;
  previas?: Previas;
}

export function ferramentasEscrita(dep: DependenciasEscrita): ToolDefinition[] {
  const { config } = dep;
  if (config.operacoes.length === 0) return [];
  const auditoria = dep.auditoria ?? new Auditoria(config.operador, config.arquivoAuditoria);
  const previas = dep.previas ?? new Previas(config.segredoPrevia, config.validadePreviaMs);

  return TODAS.filter((op) => config.operacoes.includes(op.name)).map((op) => ({
    name: op.name,
    title: op.title,
    description: op.description,
    inputShape: op.inputShape,
    annotations: op.annotations,
    run: async (args) => {
      const operacao = `${op.metodo} ${op.rota}`;
      const base = { ferramenta: op.name, metodo: op.metodo, rota: op.rota };
      const { corpo, antes } = await op.montar(args, { leitura: dep.leitura });
      if (op.financeira) {
        const acima = valoresAcimaDoTeto(corpo, config.valorMaximo);
        if (acima.length) {
          throw new Error(
            `Valor acima do teto de R$ ${config.valorMaximo} (SUPERLOGICA_ESCRITA_VALOR_MAXIMO): ${acima.join(", ")}. Nada foi gravado.`,
          );
        }
      }
      const campos = resumirCorpo(corpo);
      const hash = hashCorpo(corpo);

      if (args.confirmar !== true) {
        const { idPrevia, expiraEm } = previas.emitir(op.name, corpo, operacao);
        auditoria.registrar({ ...base, evento: "previa", previa: idPrevia.slice(-8), campos, hashCorpo: hash });
        return {
          previa: true,
          gravado: false,
          operacao,
          ...(antes ? { valoresAtuais: antes } : {}),
          enviaria: corpo,
          ...(op.financeira ? { atencao: "Financeira: confira valores, contas e datas." } : {}),
          idPrevia,
          expiraEm,
          proximoPasso: PROXIMO_PASSO,
        };
      }

      const idPrevia = typeof args.idPrevia === "string" ? args.idPrevia : "";
      try {
        if (idPrevia === "")
          throw new ErroPrevia("confirmar=true exige o idPrevia. Gere a prévia primeiro (chame sem confirmar).");
        previas.consumir(op.name, corpo, idPrevia, operacao);
      } catch (err) {
        auditoria.registrar({
          ...base,
          evento: "recusada",
          previa: idPrevia.slice(-8),
          hashCorpo: hash,
          motivo: (err as Error).message,
        });
        throw err;
      }

      // Se o registro da tentativa falhar (ex.: arquivo de auditoria sem permissão), nada é enviado.
      auditoria.registrar({ ...base, evento: "tentativa", previa: idPrevia.slice(-8), campos, hashCorpo: hash });
      let resposta: unknown;
      try {
        resposta = await dep.escrita.enviar(op.metodo, op.rota, corpo);
      } catch (err) {
        const status = (err as { status?: number }).status;
        registrarSemFalhar(auditoria, {
          ...base,
          evento: "falha",
          previa: idPrevia.slice(-8),
          hashCorpo: hash,
          statusHttp: status,
          motivo: "erro HTTP ou de rede",
        });
        throw err;
      }
      const problema = erroNoCorpo(resposta);
      registrarSemFalhar(auditoria, {
        ...base,
        evento: problema ? "falha" : "sucesso",
        previa: idPrevia.slice(-8),
        hashCorpo: hash,
        ...(problema ? { motivo: "API devolveu status de erro no corpo" } : {}),
      });
      if (problema)
        throw new Error(
          `A Superlógica não aceitou a gravação (${problema}). Nada indica que foi gravado; confira no ERP.`,
        );
      return { gravado: true, operacao, respostaDaApi: resposta };
    },
  }));
}

/** Depois que a API respondeu, uma falha do arquivo de auditoria não pode esconder o resultado. */
function registrarSemFalhar(auditoria: Auditoria, r: Parameters<Auditoria["registrar"]>[0]): void {
  try {
    auditoria.registrar(r);
  } catch (err) {
    process.stderr.write(`[auditoria] falha ao gravar o arquivo de auditoria: ${(err as Error).message}\n`);
  }
}
