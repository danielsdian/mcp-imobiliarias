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
 * Primeira versão, de menor risco: histórico de contrato e chamados de manutenção. Nada que
 * mexa com dinheiro (liquidar, reajustar, estornar) e nenhum DELETE.
 */

import { z } from "zod";
import type { ToolAnnotations, ToolDefinition } from "@mcp-imobiliarias/core/tool.js";
import type { SuperlogicaClient } from "../client.js";
import { toSuperlogicaDate } from "../tools.js";
import { Auditoria, resumirCorpo } from "./auditoria.js";
import type { CorpoEscrita, MetodoEscrita, RotaEscrita, SuperlogicaEscritaClient } from "./cliente.js";
import type { EscritaConfig, OperacaoEscrita } from "./config.js";
import { ErroPrevia, hashCorpo, Previas } from "./previa.js";

const id = (desc: string) => z.number().int().positive().describe(desc);
const texto = (desc: string, max: number) => z.string().trim().min(3).max(max).describe(desc);
const data = (desc: string) =>
  z
    .string()
    .regex(/^\d{2}\/\d{2}\/\d{4}$|^\d{4}-\d{2}-\d{2}$/, "Use DD/MM/AAAA ou AAAA-MM-DD")
    .describe(`${desc} Formato DD/MM/AAAA ou AAAA-MM-DD.`);
const hora = (desc: string) => z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM").describe(desc);
const codigo = (desc: string, max: number) => z.number().int().min(0).max(max).describe(desc);

/** Campos de confirmação, comuns a todas as ferramentas de escrita. */
const confirmacao = {
  confirmar: z
    .boolean()
    .optional()
    .describe(
      "Deixe vazio na primeira chamada: ela só mostra a prévia. Use true somente depois que o usuário aprovar a prévia de forma explícita.",
    ),
  idPrevia: z.string().max(80).optional().describe("O idPrevia devolvido pela prévia. Obrigatório com confirmar=true."),
};

const PROXIMO_PASSO =
  "Nada foi gravado. Mostre esta prévia ao usuário e pergunte se pode gravar. Só com um 'sim' explícito dele, " +
  "chame a mesma ferramenta com os mesmos argumentos, confirmar=true e o idPrevia acima. Se ele pedir mudanças, gere uma nova prévia.";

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
  name: OperacaoEscrita;
  title: string;
  description: string;
  annotations: ToolAnnotations;
  metodo: MetodoEscrita;
  rota: RotaEscrita["rota"];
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
    (m) => m !== null && typeof m === "object" && String((m as Record<string, unknown>).id_manutencao_man) === String(idManutencao),
  );
  if (!achado) throw new Error(`Manutenção ${idManutencao} não encontrada. Confira o ID com listar_manutencoes.`);
  return achado as Record<string, unknown>;
}

const OPERACOES: OperacaoSpec[] = [
  {
    name: "adicionar_historico_contrato",
    title: "Adicionar histórico ao contrato (escrita)",
    description:
      "GRAVA no ERP uma anotação no histórico de um contrato (ex.: 'inquilino avisou que sai em março'). Não altera " +
      "valores nem datas do contrato. Funciona em duas etapas: a primeira chamada só mostra a prévia; grava apenas " +
      "com confirmar=true e o idPrevia, depois que o usuário aprovar. Não escreva no texto CPF, RG ou dados bancários.",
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
      "GRAVA no ERP um novo chamado de manutenção num contrato. Funciona em duas etapas: a primeira chamada só mostra " +
      "a prévia; grava apenas com confirmar=true e o idPrevia, depois que o usuário aprovar. Os códigos de prioridade, " +
      "situação, categoria e solicitante são os da Superlógica: veja os usados em listar_manutencoes com completo=true.",
    annotations: ADITIVA,
    metodo: "POST",
    rota: "/manutencoes",
    inputShape: {
      idContrato: id("ID do contrato (id_contrato_con)."),
      descricao: texto("Descrição do problema ou serviço.", 4000),
      idImovel: id("ID do imóvel (id_imovel_imo).").optional(),
      idProprietario: id("ID do proprietário (id_proprietario_imo).").optional(),
      idInquilino: id("ID do inquilino (id_locatario_imo).").optional(),
      solicitante: codigo("Código de quem solicitou (fl_solicitante_man). Padrão: 1, o usado nos chamados existentes.", 9).optional(),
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
      "GRAVA no ERP mudanças num chamado de manutenção existente: situação, prioridade, categoria, previsão ou " +
      "descrição (substituir, ou acrescentar uma linha ao fim). Lê o chamado atual e envia todos os campos dele com só " +
      "as mudanças pedidas, para nada ser apagado. A prévia mostra antes e depois. Grava apenas com confirmar=true e " +
      "o idPrevia, depois que o usuário aprovar; se o chamado mudar no ERP entre a prévia e a confirmação, a gravação é recusada.",
    annotations: SUBSTITUI,
    metodo: "PUT",
    rota: "/manutencoes",
    inputShape: {
      idManutencao: id("ID do chamado (id_manutencao_man, de listar_manutencoes)."),
      descricao: texto("Nova descrição, que SUBSTITUI a atual. Prefira acrescentarDescricao.", 4000).optional(),
      acrescentarDescricao: texto("Linha acrescentada ao fim da descrição atual (ex.: andamento do serviço).", 1000).optional(),
      prioridade: codigo("Novo código de prioridade (fl_prioridade_man).", 9).optional(),
      situacao: codigo("Novo código de situação (fl_situacao_man).", 20).optional(),
      categoria: z.number().int().positive().max(9999).optional().describe("Novo código de categoria (fl_categoria_man)."),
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
        mudancas.ST_DESCRICAO_MAN = descricaoAtual.trimEnd() === "" ? a.acrescentarDescricao : `${descricaoAtual.trimEnd()}\n${a.acrescentarDescricao}`;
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
export const FERRAMENTAS_ESCRITA = OPERACOES.map((o) => o.name);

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

  return OPERACOES.filter((op) => config.operacoes.includes(op.name)).map((op) => ({
    name: op.name,
    title: op.title,
    description: op.description,
    inputShape: op.inputShape,
    annotations: op.annotations,
    run: async (args) => {
      const operacao = `${op.metodo} ${op.rota}`;
      const base = { ferramenta: op.name, metodo: op.metodo, rota: op.rota };
      const { corpo, antes } = await op.montar(args, { leitura: dep.leitura });
      const campos = resumirCorpo(corpo);
      const hash = hashCorpo(corpo);

      if (args.confirmar !== true) {
        const { idPrevia, expiraEm } = previas.emitir(op.name, corpo);
        auditoria.registrar({ ...base, evento: "previa", previa: idPrevia.slice(-8), campos, hashCorpo: hash });
        return {
          previa: true,
          gravado: false,
          operacao,
          ...(antes ? { valoresAtuais: antes } : {}),
          enviaria: corpo,
          idPrevia,
          expiraEm,
          proximoPasso: PROXIMO_PASSO,
        };
      }

      const idPrevia = typeof args.idPrevia === "string" ? args.idPrevia : "";
      try {
        if (idPrevia === "") throw new ErroPrevia("confirmar=true exige o idPrevia. Gere a prévia primeiro (chame sem confirmar).");
        previas.consumir(op.name, corpo, idPrevia);
      } catch (err) {
        auditoria.registrar({ ...base, evento: "recusada", previa: idPrevia.slice(-8), hashCorpo: hash, motivo: (err as Error).message });
        throw err;
      }

      // Se o registro da tentativa falhar (ex.: arquivo de auditoria sem permissão), nada é enviado.
      auditoria.registrar({ ...base, evento: "tentativa", previa: idPrevia.slice(-8), campos, hashCorpo: hash });
      let resposta: unknown;
      try {
        resposta = await dep.escrita.enviar(op.metodo, op.rota, corpo);
      } catch (err) {
        const status = (err as { status?: number }).status;
        registrarSemFalhar(auditoria, { ...base, evento: "falha", previa: idPrevia.slice(-8), hashCorpo: hash, statusHttp: status, motivo: "erro HTTP ou de rede" });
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
      if (problema) throw new Error(`A Superlógica não aceitou a gravação (${problema}). Nada indica que foi gravado; confira no ERP.`);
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
