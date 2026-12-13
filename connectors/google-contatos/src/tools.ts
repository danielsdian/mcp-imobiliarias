// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Ferramentas do Google Contatos. Somente leitura.
 */

import { z } from "zod";
import type { ToolDefinition } from "@mcp-imobiliarias/core/tool.js";
import { type GoogleContactsClient, simplificarContato } from "./client.js";
import { compararComErp, type PessoaErp } from "./comparacao.js";

/** Limites da comparação: pessoas por chamada e páginas de 1000 contatos lidas do Google. */
export const MAX_PESSOAS_COMPARACAO = 500;
export const MAX_PAGINAS_AGENDA = 20;

const pessoaErp = z.object({
  id: z.union([z.string().max(64), z.number().int()]).optional().describe("ID da pessoa no ERP (id_pessoa_pes)."),
  nome: z.string().min(1).max(200).describe("Nome da pessoa no ERP (st_nome_pes)."),
  telefones: z
    .array(z.string().max(100))
    .max(10)
    .optional()
    .describe("Telefones do ERP (st_telefone_pes, st_celular_pes...). Um campo com vários números separados por / ou , também serve."),
  emails: z.array(z.string().max(200)).max(10).optional().describe("E-mails do ERP (st_email_pes)."),
});

export function googleContactsTools(client: GoogleContactsClient): ToolDefinition[] {
  return [
    {
      name: "buscar_contatos_google",
      title: "Buscar contatos no Google",
      description:
        "Busca na agenda do Google Contatos por nome, telefone, e-mail ou empresa. " +
        "Útil para achar o telefone de um inquilino, proprietário ou fornecedor citado no ERP.",
      inputShape: {
        busca: z.string().min(1).max(200).describe("Nome, telefone, e-mail ou empresa."),
        limite: z.number().int().min(1).max(30).optional().describe("Máximo de resultados (até 30, padrão 20)."),
      },
      run: async (a) => {
        const result = (await client.buscar(a.busca as string, (a.limite as number | undefined) ?? 20)) as {
          results?: unknown[];
        };
        return (result.results ?? []).map(simplificarContato);
      },
    },
    {
      name: "listar_contatos_google",
      title: "Listar contatos do Google",
      description:
        "Lista os contatos da agenda do Google, dos alterados mais recentemente para os mais antigos. " +
        "Use proximaPagina para continuar.",
      inputShape: {
        porPagina: z.number().int().min(1).max(200).optional().describe("Contatos por página (padrão 100)."),
        proximaPagina: z.string().max(500).optional().describe("Valor de proximaPagina devolvido na chamada anterior."),
      },
      run: async (a) => {
        const result = (await client.listar(
          (a.porPagina as number | undefined) ?? 100,
          a.proximaPagina as string | undefined,
        )) as { connections?: unknown[]; nextPageToken?: string; totalPeople?: number };
        return {
          total: result.totalPeople,
          proximaPagina: result.nextPageToken,
          contatos: (result.connections ?? []).map(simplificarContato),
        };
      },
    },
    {
      name: "detalhar_contato_google",
      title: "Detalhar contato do Google",
      description: 'Todos os dados de um contato, pelo id ("people/...") devolvido na busca ou na listagem.',
      inputShape: { id: z.string().regex(/^people\/[A-Za-z0-9_-]{1,128}$/).describe('Id no formato "people/c123..."') },
      run: async (a) => simplificarContato(await client.contato(a.id as string)),
    },
    {
      name: "comparar_contatos_erp_google",
      title: "Comparar contatos do ERP com o Google",
      description:
        "Relatório de divergências entre o cadastro do ERP e a agenda do Google (que é a agenda do celular e, por " +
        "consequência, do WhatsApp). Primeiro leia as pessoas no conector do ERP (listar_pessoas, " +
        "listar_proprietarios, listar_inquilinos...) e envie aqui nome, telefones e e-mails de cada uma, em lotes de " +
        `até ${MAX_PESSOAS_COMPARACAO}. A ferramenta lê a agenda inteira do Google e casa cada pessoa por telefone ` +
        "(ignorando formatação, DDI 55 e o nono dígito), e-mail ou, em último caso, nome. Devolve um resumo e, por " +
        "pessoa: situacao (igual, divergente, ausente_no_google), o contato do Google encontrado, nome diferente, " +
        "telefones e e-mails do ERP que faltam no Google, dados que só existem no Google e avisos (duplicados, achado " +
        "só pelo nome). Só lê: não altera nada no Google nem no ERP. Por padrão, omite as pessoas iguais.",
      inputShape: {
        pessoas: z
          .array(pessoaErp)
          .min(1)
          .max(MAX_PESSOAS_COMPARACAO)
          .describe("Pessoas do ERP a comparar, com os dados como estão no ERP."),
        incluirIguais: z.boolean().optional().describe("Inclui também as pessoas sem divergência (padrão: não)."),
      },
      run: async (a) => {
        const agenda = await client.listarTodos(MAX_PAGINAS_AGENDA);
        return compararComErp(a.pessoas as PessoaErp[], agenda.contatos, {
          incluirIguais: a.incluirIguais as boolean | undefined,
          agendaLidaInteira: agenda.completa,
        });
      },
    },
  ];
}
