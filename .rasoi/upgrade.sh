#!/usr/bin/env bash
# Bring `rasoi-main` up to a new upstream release, by merging it.
#
#   .rasoi/upgrade.sh v0.9.0
#
# Merges the tag into rasoi-main, removes every workflow it brings back except
# ours, moves .rasoi/BASE, and commits. Nothing is pushed: build it, try it,
# then `/pp` (or `git push origin rasoi-main`), which starts the image build.
# A merge never rewrites rasoi-main, so nobody's checkout or /pp needs a force.
set -euo pipefail

new=${1:?usage: .rasoi/upgrade.sh <upstream tag, e.g. v0.9.0>}
cd "$(git rev-parse --show-toplevel)"

[ "$(git branch --show-current)" = rasoi-main ] || { echo "check out rasoi-main first" >&2; exit 1; }
[ -z "$(git status --porcelain)" ] || { echo "working tree not clean" >&2; exit 1; }
git fetch -q upstream --tags
git fetch -q origin rasoi-main
git merge -q --ff-only origin/rasoi-main
git rev-parse -q --verify "refs/tags/$new^{commit}" >/dev/null || { echo "no tag $new" >&2; exit 1; }
old=$(cat .rasoi/BASE)

git merge --no-ff --no-commit "$new" >/dev/null 2>&1 || true

# Upstream's workflows stay out, whether the merge re-added one or conflicted
# on one we had deleted.
# (A conflicted file is listed once per merge stage, hence the sort -u.)
workflows=$(git ls-files .github/workflows | sort -u | grep -vx '.github/workflows/rasoi-image.yml' || true)
if [ -n "$workflows" ]; then
  printf '%s\n' "$workflows" | xargs git rm -q -f --ignore-unmatch --
fi

conflicts=$(git diff --name-only --diff-filter=U)
printf '%s\n' "$new" > .rasoi/BASE
git add .rasoi/BASE .github/workflows

if [ -n "$conflicts" ]; then
  echo "Merging $new left conflicts in:" >&2
  echo "$conflicts" | sed 's/^/  /' >&2
  echo "Resolve them, then: git add -A && git commit -m 'rasoi: merge upstream $new'" >&2
  echo "(A patch upstream has since released usually resolves to upstream's side.)" >&2
  exit 1
fi

git commit -q -m "rasoi: merge upstream $new (was $old)"
echo "rasoi-main now has $new. Build and try it, then /pp to push and build the image."
echo "Read upstream's release notes for librechat.yaml changes before deploying."
