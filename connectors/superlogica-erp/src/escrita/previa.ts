// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Prévia assinada: toda escrita acontece em duas chamadas. A primeira devolve o que seria
 * enviado e um idPrevia; a segunda só grava com confirmar=true, o mesmo idPrevia e argumentos
 * que gerem exatamente o mesmo corpo.
 *
 * A implementação (HMAC-SHA256 conferido com `timingSafeEqual`, validade e uso único) está em
 * `@mcp-imobiliarias/core/escrita.js`. Aqui o segredo vem de SUPERLOGICA_ESCRITA_SEGREDO
 * (várias instâncias com o mesmo segredo aceitam as prévias umas das outras) e a validade é
 * configurável (padrão de 10 minutos).
 */

export { ErroPrevia, jsonCanonico, Previas } from "@mcp-imobiliarias/core/escrita.js";
export { hashConteudo as hashCorpo } from "@mcp-imobiliarias/core/escrita.js";
