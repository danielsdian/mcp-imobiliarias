#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
# Recria, com a identidade da GitHub App do bot, os commits que um agente de IA fez num PR.
# Uso (só no workflow `bot-commits.yml`): `recriar-commits-bot.sh`, com as variáveis:
#   GH_TOKEN  token de instalação da App (Contents: escrita, Pull requests: leitura);
#   REPO      dono/repositório; PR número do PR;
#   BOT_LOGIN login da App (ex.: `minha-app[bot]`), para aceitar commits que o próprio bot já recriou;
#   AGENTES   logins de agente aceitos, separados por espaço (padrão: "claude").
#
# Por que existe: o DCO é uma declaração de pessoa, e um agente não pode assiná-lo no lugar do
# mantenedor. Com este script, o autor real dos commits do agente passa a ser o bot. O commit é
# criado pela API sem assinatura própria, então o GitHub o assina e o marca como verificado. O
# `conferir-dco.sh` isenta esses commits; o mantenedor faz a declaração dele no squash.
#
# Travas: só PR aberto de branch deste repositório contra a main; a branch precisa já conter a
# main (senão o commit único desfaria mudanças dela); todo commit sem merge precisa ser de um
# agente da lista ou do próprio bot (commit de pessoa nunca vira commit do bot); PR que mexe em
# `.github/workflows/` é recusado (a App não tem a permissão Workflows, de propósito); a branch é
# atualizada só se ainda estiver no mesmo commit lido no início.
set -euo pipefail

: "${GH_TOKEN:?GH_TOKEN ausente}" "${REPO:?REPO ausente}" "${PR:?PR ausente}" "${BOT_LOGIN:?BOT_LOGIN ausente}"
agentes=${AGENTES:-claude}

falhar() { echo "::error::$*" >&2; exit 1; }

[[ "$PR" =~ ^[0-9]+$ ]] || falhar "Número de PR inválido."

pr_json=$(gh api "repos/$REPO/pulls/$PR")
estado=$(jq -r .state <<< "$pr_json")
repo_head=$(jq -r .head.repo.full_name <<< "$pr_json")
base_ref=$(jq -r .base.ref <<< "$pr_json")
branch=$(jq -r .head.ref <<< "$pr_json")
head_sha=$(jq -r .head.sha <<< "$pr_json")
titulo=$(jq -r .title <<< "$pr_json")

[[ "$estado" == "open" ]] || falhar "O PR #$PR não está aberto."
[[ "$repo_head" == "$REPO" ]] || falhar "O PR #$PR vem de fork; o bot só recria branch deste repositório."
[[ "$base_ref" == "main" ]] || falhar "O PR #$PR não é contra a main."
[[ "$branch" != "main" && "$branch" =~ ^[A-Za-z0-9._/-]+$ ]] || falhar "Nome de branch não aceito: $branch"

main_sha=$(gh api "repos/$REPO/commits/main" --jq .sha)
atras=$(gh api "repos/$REPO/compare/$main_sha...$head_sha" --jq .behind_by)
[[ "$atras" == "0" ]] || falhar "A branch está $atras commit(s) atrás da main. Use 'Update branch' no PR e rode de novo."

# Commits do PR (até 250, o limite da API). Merges são ignorados.
commits=$(gh api "repos/$REPO/pulls/$PR/commits?per_page=100" --paginate --jq '.[] | select((.parents | length) == 1) | [.sha, (.author.login // ""), (.commit.author.email // "")] | @tsv')
[[ -n "$commits" ]] || falhar "O PR #$PR não tem commits sem merge para recriar."

shas=()
while IFS=$'\t' read -r sha login email; do
  ok=""
  for a in $agentes; do [[ "$login" == "$a" ]] && ok=1; done
  [[ "$login" == "$BOT_LOGIN" ]] && ok=1
  [[ -n "$ok" ]] || falhar "Commit ${sha:0:12} é de '$login' ($email), que não é agente da lista. Commit de pessoa precisa do sign-off dela."
  shas+=("${sha:0:12}")
done <<< "$commits"

arquivos=$(gh api "repos/$REPO/compare/$main_sha...$head_sha" --jq '.files[].filename')
if grep -q '^\.github/workflows/' <<< "$arquivos"; then
  falhar "O PR #$PR altera .github/workflows/. A App não tem a permissão Workflows; esse PR precisa do sign-off do mantenedor."
fi

arvore=$(gh api "repos/$REPO/git/commits/$head_sha" --jq .tree.sha)
mensagem=$(printf '%s\n\nCommits do agente recriados pelo bot: %s\n\nCo-Authored-By: Claude <noreply@anthropic.com>\n' "$titulo" "${shas[*]}")

corpo=$(jq -n --arg m "$mensagem" --arg t "$arvore" --arg p "$main_sha" '{message: $m, tree: $t, parents: [$p]}')
novo=$(gh api -X POST "repos/$REPO/git/commits" --input - --jq .sha <<< "$corpo")

verificado=$(gh api "repos/$REPO/git/commits/$novo" --jq '.verification.verified')
[[ "$verificado" == "true" ]] || falhar "O GitHub não assinou o commit $novo; a branch não foi alterada."

atual=$(gh api "repos/$REPO/git/ref/heads/$branch" --jq .object.sha)
[[ "$atual" == "$head_sha" ]] || falhar "A branch mudou durante a execução; rode de novo."

gh api -X PATCH "repos/$REPO/git/refs/heads/$branch" -f sha="$novo" -F force=true > /dev/null
echo "PR #$PR: ${#shas[@]} commit(s) do agente recriados em ${novo:0:12}, verificado pelo GitHub."
