#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
# Confere o sign-off (DCO) dos commits de um PR: uso `conferir-dco.sh <base> <head>`.
# Cada commit (sem merges) de pessoa precisa de uma linha `Signed-off-by: Nome <email>` com o
# e-mail do autor ou de quem commitou. Isentos: commits de bots (Dependabot, GitHub Actions).
# Sign-off de IA não vale: o DCO é uma declaração de uma pessoa (veja CONTRIBUTING.md).
set -euo pipefail

base=${1:?uso: conferir-dco.sh <base> <head>}
head=${2:?uso: conferir-dco.sh <base> <head>}
# Domínios e nomes de assistentes de IA, cujo sign-off é recusado.
ia='@anthropic\.com>|@openai\.com>|@google\.com>.*(gemini|bard)|copilot|\bclaude\b|\bcodex\b|\bgemini\b|\bcursor\b'

falhas=0
while read -r sha; do
  [ -n "$sha" ] || continue
  autor=$(git log -1 --format='%ae' "$sha")
  commitador=$(git log -1 --format='%ce' "$sha")
  case "$autor" in *"[bot]@users.noreply.github.com") continue ;; esac

  assinaturas=$(git log -1 --format='%(trailers:key=Signed-off-by,valueonly,unfold)' "$sha" | sed '/^$/d')
  if [ -z "$assinaturas" ]; then
    echo "::error::Commit ${sha:0:12} sem Signed-off-by (use git commit -s)."
    falhas=$((falhas + 1)); continue
  fi
  if ! printf '%s\n' "$assinaturas" | grep -Eiv "$ia" | grep -Fiq -e "<$autor>" -e "<$commitador>"; then
    echo "::error::Commit ${sha:0:12}: o Signed-off-by precisa ser de uma pessoa, com o e-mail do autor ($autor) ou de quem commitou ($commitador); sign-off de IA não vale."
    falhas=$((falhas + 1))
  fi
done < <(git rev-list --no-merges "$base..$head")

if [ "$falhas" -gt 0 ]; then
  echo "$falhas commit(s) sem DCO válido. Para corrigir: git rebase --signoff <base> (como a pessoa que assina)." >&2
  exit 1
fi
echo "DCO ok."
