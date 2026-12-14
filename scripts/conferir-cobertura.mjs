#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Soma a cobertura de TypeScript (vitest/v8), Python (coverage.py) e Go (go test) e falha se o total
 * de instruções ficar abaixo de 90% ou o de ramos abaixo de 80% (critérios Gold do OpenSSF).
 * Uso: node scripts/conferir-cobertura.mjs <ts-summary.json> <python-coverage.json> <go-coverage.out>
 * Ramos: TypeScript e Python. O Go não mede ramos com a ferramenta padrão (veja CONTRIBUTING.md).
 */
import { readFileSync } from "node:fs";

const MIN_INSTRUCOES = 90;
const MIN_RAMOS = 80;
const [tsArq, pyArq, goArq] = process.argv.slice(2);
if (!tsArq || !pyArq || !goArq) {
  console.error("uso: conferir-cobertura.mjs <ts-summary.json> <python-coverage.json> <go-coverage.out>");
  process.exit(2);
}

const ts = JSON.parse(readFileSync(tsArq, "utf8")).total;
const py = JSON.parse(readFileSync(pyArq, "utf8")).totals;
let goTotal = 0;
let goCobertas = 0;
for (const linha of readFileSync(goArq, "utf8").split("\n").slice(1)) {
  const m = /\s(\d+)\s(\d+)$/.exec(linha);
  if (!m) continue;
  goTotal += Number(m[1]);
  if (Number(m[2]) > 0) goCobertas += Number(m[1]);
}

const linhas = [
  { nome: "TypeScript", cobertas: ts.statements.covered, total: ts.statements.total, rc: ts.branches.covered, rt: ts.branches.total },
  { nome: "Python", cobertas: py.covered_lines, total: py.num_statements, rc: py.covered_branches, rt: py.num_branches },
  { nome: "Go", cobertas: goCobertas, total: goTotal, rc: 0, rt: 0 },
];
const pct = (a, b) => (b === 0 ? 100 : (a / b) * 100);
const soma = (campo) => linhas.reduce((s, l) => s + l[campo], 0);

console.log("| Linguagem | Instruções | Ramos |\n| :---- | :---- | :---- |");
for (const l of linhas) {
  const ramos = l.rt === 0 ? "não medido" : `${pct(l.rc, l.rt).toFixed(1)}% (${l.rc}/${l.rt})`;
  console.log(`| ${l.nome} | ${pct(l.cobertas, l.total).toFixed(1)}% (${l.cobertas}/${l.total}) | ${ramos} |`);
}
const instrucoes = pct(soma("cobertas"), soma("total"));
const ramos = pct(soma("rc"), soma("rt"));
console.log(`| **Total** | **${instrucoes.toFixed(1)}%** | **${ramos.toFixed(1)}%** (TS e Python) |`);

let falhou = false;
if (instrucoes < MIN_INSTRUCOES) {
  console.error(`::error::Cobertura de instruções ${instrucoes.toFixed(1)}% abaixo de ${MIN_INSTRUCOES}%.`);
  falhou = true;
}
if (ramos < MIN_RAMOS) {
  console.error(`::error::Cobertura de ramos ${ramos.toFixed(1)}% abaixo de ${MIN_RAMOS}%.`);
  falhou = true;
}
process.exit(falhou ? 1 : 0);
