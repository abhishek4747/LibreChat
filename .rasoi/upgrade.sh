#!/usr/bin/env bash
# Rebuild the `rasoi` branch on a new upstream release.
#
#   .rasoi/upgrade.sh v0.9.0
#
# Makes `rasoi-next` = <new tag> + a fresh scaffolding commit + every patch on
# `rasoi` after the old base, cherry-picked in order. Nothing is pushed and
# `rasoi` is not moved: review, test, then follow the steps it prints.
set -euo pipefail

new=${1:?usage: .rasoi/upgrade.sh <upstream tag, e.g. v0.9.0>}
cd "$(git rev-parse --show-toplevel)"

[ -z "$(git status --porcelain)" ] || { echo "working tree not clean" >&2; exit 1; }
git fetch -q upstream --tags
git rev-parse -q --verify "refs/tags/$new^{commit}" >/dev/null || { echo "no tag $new" >&2; exit 1; }

old=$(git show rasoi:.rasoi/BASE)
scaffold_subject='rasoi: fork scaffolding'
patches=$(git log --reverse --format='%H %s' "$old..rasoi" | grep -v " $scaffold_subject" | cut -d' ' -f1 || true)

git checkout -q -B rasoi-next "$new"
git rm -q -r --ignore-unmatch .github/workflows
git checkout rasoi -- .github/workflows/rasoi-image.yml .rasoi
printf '%s\n' "$new" > .rasoi/BASE
git add -A .github/workflows .rasoi
git commit -q -m "$scaffold_subject on $new"

for c in $patches; do
  if ! git cherry-pick -x "$c" >/dev/null; then
    echo "cherry-pick of $(git log -1 --format='%h %s' "$c") stopped." >&2
    echo "Resolve, 'git cherry-pick --continue', then re-run the rest by hand:" >&2
    echo "  remaining: $(echo "$patches" | sed -n "/$c/,\$p" | tail -n +2 | tr '\n' ' ')" >&2
    exit 1
  fi
done

cat <<MSG
rasoi-next is $new + $(echo "$patches" | grep -c . || true) patch(es). When it builds and works:

  git branch -f rasoi rasoi-next && git checkout rasoi
  git push --force-with-lease origin rasoi
  git tag $new-rasoi.1 && git push origin $new-rasoi.1

then set the image in rasoi-labs' ops/scripts/chat/docker-compose.yml.
MSG
