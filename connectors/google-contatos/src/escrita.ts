// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Escrita no Google Contatos: criar um contato e atualizar nome, telefones e e-mails
 * de um contato existente. Desligada por padrão (GOOGLE_CONTATOS_ESCRITA=true liga) e
 * exige um refresh token com o escopo .../auth/contacts.
 *
 * Salvaguardas:
 * - Só duas rotas, fixas: people:createContact (POST) e people/{id}:updateContact
 *   (PATCH). Não há exclusão de contatos.
 * - Toda gravação acontece em duas chamadas. A primeira, sem `confirmacao`, só lê e
 *   devolve a prévia (antes e depois) e um código. A segunda grava só se o código
 *   bater, e o código muda se o contato mudou no Google (etag) ou se o pedido for
 *   diferente da prévia.
 * - Cada gravação deixa uma linha de auditoria no stderr com a ação, o id do contato
 *   e os nomes dos campos alterados, sem os valores.
 */

import { createHash } from "node:crypto";
import { ApiError, type FetchLike, defaultFetch } from "@mcp-imobiliarias/core/http.js";
import { type GoogleContactsClient, PEOPLE_BASE_URL, RESOURCE_NAME, simplificarContato } from "./client.js";
import { normalizarEmail } from "./comparacao.js";
import { mesmoTelefone, normalizarTelefone } from "./telefone.js";

const SERVICE = "O Google Contatos";
/** Campos que a escrita pode alterar (updatePersonFields). */
export type CampoEditavel = "names" | "phoneNumbers" | "emailAddresses";

interface Telefone {
  value?: string;
  type?: string;
  [k: string]: unknown;
}
interface Email {
  value?: string;
  type?: string;
  [k: string]: unknown;
}
interface PessoaEditavel {
  resourceName?: string;
  etag?: string;
  names?: Array<{ displayName?: string; unstructuredName?: string; [k: string]: unknown }>;
  phoneNumbers?: Telefone[];
  emailAddresses?: Email[];
}

export interface PedidoAtualizacao {
  id: string;
  nome?: string;
  adicionarTelefones?: string[];
  removerTelefones?: string[];
  adicionarEmails?: string[];
  removerEmails?: string[];
  confirmacao?: string;
}

export interface PedidoCriacao {
  nome: string;
  telefones?: string[];
  emails?: string[];
  confirmacao?: string;
}

export type Auditoria = (linha: string) => void;

/** Código de confirmação: 12 caracteres hexadecimais derivados do que será gravado. */
export function codigoConfirmacao(conteudo: unknown): string {
  return createHash("sha256").update(JSON.stringify(conteudo)).digest("hex").slice(0, 12);
}

function telefoneParaGravar(texto: string): string {
  const n = normalizarTelefone(texto);
  if (!n) throw new ApiError(`"${texto}" não parece um telefone.`);
  return n.e164 ?? texto.trim();
}

function emailParaGravar(texto: string): string {
  const e = normalizarEmail(texto);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new ApiError(`"${texto}" não parece um e-mail.`);
  return e;
}

const resumo = (p: PessoaEditavel) => ({
  nome: p.names?.[0]?.displayName ?? p.names?.[0]?.unstructuredName,
  telefones: (p.phoneNumbers ?? []).map((t) => t.value).filter(Boolean),
  emails: (p.emailAddresses ?? []).map((e) => e.value).filter(Boolean),
});

export class GoogleContactsWriter {
  constructor(
    private readonly client: GoogleContactsClient,
    private readonly timeoutMs: number,
    private readonly fetchImpl: FetchLike = defaultFetch,
    private readonly auditoria: Auditoria = (l) => console.error(l),
    private readonly agora: () => Date = () => new Date(),
  ) {}

  private async enviar(method: "POST" | "PATCH", url: string, body: unknown): Promise<unknown> {
    const headers = { ...(await this.client.autorizacao()), Accept: "application/json", "Content-Type": "application/json" };
    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        method,
        headers,
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      throw new ApiError(`Falha de rede ao gravar no Google Contatos: ${(err as Error).message}`);
    }
    const texto = await response.text();
    if (!response.ok) {
      const dica =
        response.status === 403
          ? " O refresh token precisa do escopo de escrita: gere outro com `npm run google:auth -- --escrita`."
          : response.status === 400 && texto.includes("etag")
            ? " O contato mudou no Google depois da prévia: gere a prévia de novo."
            : "";
      throw new ApiError(`${SERVICE} recusou a gravação (HTTP ${response.status}).${dica} Detalhe: ${texto.slice(0, 300)}`, response.status);
    }
    return texto.trim() ? JSON.parse(texto) : {};
  }

  private auditar(acao: string, id: string, campos: string[]) {
    this.auditoria(`[google-contatos] auditoria ${this.agora().toISOString()} ${acao} ${id} campos=${campos.join(",")}`);
  }

  async atualizar(p: PedidoAtualizacao): Promise<unknown> {
    if (!RESOURCE_NAME.test(p.id)) throw new ApiError(`Id inválido: "${p.id}". Use o valor "people/..." da busca.`);
    const atual = (await this.client.contatoParaEdicao(p.id)) as PessoaEditavel;
    const avisos: string[] = [];
    const campos: CampoEditavel[] = [];
    const corpo: PessoaEditavel = { etag: atual.etag };

    if (p.nome !== undefined && p.nome.trim() !== (atual.names?.[0]?.displayName ?? "")) {
      corpo.names = [{ unstructuredName: p.nome.trim() }];
      campos.push("names");
    }

    if (p.adicionarTelefones?.length || p.removerTelefones?.length) {
      const remover = (p.removerTelefones ?? []).map((t) => normalizarTelefone(t) ?? { chave: t, semDdd: false });
      const atuais = atual.phoneNumbers ?? [];
      const mantidos = atuais.filter((t) => {
        const n = normalizarTelefone(t.value ?? "");
        return !(n && remover.some((r) => mesmoTelefone(r, n)));
      });
      for (const [i, r] of remover.entries()) {
        if (!atuais.some((t) => { const n = normalizarTelefone(t.value ?? ""); return n && mesmoTelefone(n, r); })) {
          avisos.push(`Telefone a remover não está no contato: ${p.removerTelefones![i]}`);
        }
      }
      const novos: Telefone[] = [];
      for (const texto of p.adicionarTelefones ?? []) {
        const valor = telefoneParaGravar(texto);
        const n = normalizarTelefone(valor)!;
        const jaTem = [...mantidos, ...novos].some((t) => { const m = normalizarTelefone(t.value ?? ""); return m && mesmoTelefone(m, n); });
        if (jaTem) avisos.push(`Telefone já está no contato: ${texto}`);
        else novos.push({ value: valor, type: "mobile" });
      }
      if (novos.length || mantidos.length !== atuais.length) {
        corpo.phoneNumbers = [...mantidos, ...novos];
        campos.push("phoneNumbers");
      }
    }

    if (p.adicionarEmails?.length || p.removerEmails?.length) {
      const remover = (p.removerEmails ?? []).map(normalizarEmail);
      const atuais = atual.emailAddresses ?? [];
      const mantidos = atuais.filter((e) => !remover.includes(normalizarEmail(e.value ?? "")));
      for (const r of remover) {
        if (!atuais.some((e) => normalizarEmail(e.value ?? "") === r)) avisos.push(`E-mail a remover não está no contato: ${r}`);
      }
      const novos: Email[] = [];
      for (const texto of p.adicionarEmails ?? []) {
        const valor = emailParaGravar(texto);
        if ([...mantidos, ...novos].some((e) => normalizarEmail(e.value ?? "") === valor)) avisos.push(`E-mail já está no contato: ${valor}`);
        else novos.push({ value: valor });
      }
      if (novos.length || mantidos.length !== atuais.length) {
        corpo.emailAddresses = [...mantidos, ...novos];
        campos.push("emailAddresses");
      }
    }

    if (campos.length === 0) return { acao: "nada_a_gravar", id: p.id, avisos };

    const depois = { ...resumo(atual), ...resumo({ ...atual, ...corpo }) };
    const codigo = codigoConfirmacao({ acao: "atualizar", id: p.id, etag: atual.etag, corpo });

    if (!p.confirmacao) {
      return {
        acao: "previa",
        id: p.id,
        antes: resumo(atual),
        depois,
        campos_alterados: campos,
        avisos,
        codigoConfirmacao: codigo,
        proximo_passo:
          "Mostre a prévia ao usuário. Só chame de novo, com os mesmos argumentos e confirmacao igual a este código, " +
          "se o usuário aprovar explicitamente esta alteração.",
      };
    }
    if (p.confirmacao !== codigo) {
      throw new ApiError(
        "O código de confirmação não corresponde a esta alteração: o contato mudou no Google ou os argumentos são " +
          "diferentes dos da prévia. Gere a prévia de novo (sem confirmacao) e peça nova aprovação.",
      );
    }

    const url = `${PEOPLE_BASE_URL}/${p.id}:updateContact?updatePersonFields=${campos.join(",")}&personFields=names,phoneNumbers,emailAddresses`;
    const gravado = await this.enviar("PATCH", url, corpo);
    this.auditar("atualizar", p.id, campos);
    return { acao: "gravado", contato: simplificarContato(gravado), avisos };
  }

  async criar(p: PedidoCriacao): Promise<unknown> {
    const corpo: PessoaEditavel = { names: [{ unstructuredName: p.nome.trim() }] };
    const telefones = [...new Set((p.telefones ?? []).map(telefoneParaGravar))];
    const emails = [...new Set((p.emails ?? []).map(emailParaGravar))];
    if (telefones.length) corpo.phoneNumbers = telefones.map((value) => ({ value, type: "mobile" }));
    if (emails.length) corpo.emailAddresses = emails.map((value) => ({ value }));

    const codigo = codigoConfirmacao({ acao: "criar", corpo });
    if (!p.confirmacao) {
      return {
        acao: "previa",
        novo_contato: { nome: p.nome.trim(), telefones, emails },
        codigoConfirmacao: codigo,
        proximo_passo:
          "Confira antes com buscar_contatos_google se o contato já não existe. Mostre a prévia ao usuário e só chame " +
          "de novo, com os mesmos argumentos e confirmacao igual a este código, se ele aprovar explicitamente.",
      };
    }
    if (p.confirmacao !== codigo) {
      throw new ApiError(
        "O código de confirmação não corresponde a este contato: os argumentos são diferentes dos da prévia. " +
          "Gere a prévia de novo (sem confirmacao) e peça nova aprovação.",
      );
    }
    const url = `${PEOPLE_BASE_URL}/people:createContact?personFields=names,phoneNumbers,emailAddresses`;
    const gravado = (await this.enviar("POST", url, corpo)) as PessoaEditavel;
    this.auditar("criar", gravado.resourceName ?? "people/?", Object.keys(corpo));
    return { acao: "gravado", contato: simplificarContato(gravado) };
  }
}
