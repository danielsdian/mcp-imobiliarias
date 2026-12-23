// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias

/** Conjunto "nome@versão" de tudo que aparece na árvore do `npm ls --omit=dev --all --json`. */
export function dependenciasDeProducao(arvore) {
  const refs = new Set();
  const visitar = (deps = {}) => {
    for (const [nome, info] of Object.entries(deps)) {
      if (info.version) refs.add(`${nome}@${info.version}`);
      visitar(info.dependencies);
    }
  };
  visitar(arvore.dependencies);
  return refs;
}

/** Deixa no SBOM CycloneDX só os componentes (e as arestas) que estão em `producao`. */
export function somenteProducao(sbom, producao) {
  const components = sbom.components.filter((c) => producao.has(c["bom-ref"]));
  const faltando = [...producao].filter((ref) => !components.some((c) => c["bom-ref"] === ref));
  if (faltando.length > 0) throw new Error(`Dependências de produção fora do SBOM: ${faltando.join(", ")}`);
  const mantidos = new Set([sbom.metadata.component["bom-ref"], ...producao]);
  const dependencies = sbom.dependencies
    .filter((d) => mantidos.has(d.ref))
    .map((d) => ({ ...d, dependsOn: (d.dependsOn ?? []).filter((ref) => mantidos.has(ref)) }));
  return { ...sbom, components, dependencies };
}
