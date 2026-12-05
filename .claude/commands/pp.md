---
description: Commit everything here and push straight to rasoi-main (which builds the image), then pull the main checkout
argument-hint: [optional commit message or subject]
allowed-tools: Bash(git status:*), Bash(git diff:*), Bash(git log:*), Bash(git add:*), Bash(git commit:*), Bash(git fetch:*), Bash(git rebase:*), Bash(git push:*), Bash(git pull:*), Bash(git branch:*), Bash(git rev-parse:*), Bash(git worktree:*), Bash(git merge-base:*), Bash(gh run list:*), Bash(npx eslint:*), Bash(npx prettier:*), Bash(npx jest:*), Read, Edit, Write, Grep, Glob
---

This is rasoi's fork of LibreChat. Its working branch is **`rasoi-main`**, not
`main`: `main` and `dev` are upstream's, are never pushed here, and a push to
either would run upstream's workflows in the fork. Every push to `rasoi-main`
builds `ghcr.io/abhishek4747/librechat:<base>-<sha7>` and `:rasoi-main`
(`.github/workflows/rasoi-image.yml`). How the fork works is
[.rasoi/README.md](../../.rasoi/README.md).

Commit the work in this checkout and land it on `origin/rasoi-main` in one
shot, then bring the main checkout up to date. If this checkout is a worktree
on a throwaway branch, "push" means pushing this commit to `rasoi-main`, not
merging the branch.

`$ARGUMENTS`: if present, the commit message (or its subject, with a body you
write). If empty, write the whole message from the diff.

## Stop first if

- **This is an `upstream-pr/` branch.** That work goes upstream as a pull
  request, from a branch off `upstream/dev`, never through `rasoi-main`. Say so
  and stop. (Carrying an upstream fix onto rasoi-main is a cherry-pick from a
  checkout of `rasoi-main`, and then `/pp` is fine.)
- **The branch wasn't cut from rasoi-main.** `git log --oneline origin/rasoi-main..HEAD`
  should list only this work. If it lists upstream's commits (a branch off
  `upstream/dev`), pushing would carry upstream's unreleased work into the
  image: stop and say so.
- **The remote is wrong.** `git remote get-url origin` must be the
  abhishek4747 fork. `upstream`'s push URL is `DISABLE`; never change it.

## Before committing

- Lint and format what changed: `npx eslint <changed .ts/.tsx/.js files>` and
  `npx prettier --check <the same>`. Fix what they report.
- Run the tests related to what changed, from `client/` for client files:
  `npx jest --ci --findRelatedTests <files>` (with `NODE_ENV=development`).
  These need `npm ci` and `npm run build:packages` once per checkout; if they
  haven't been run, say the tests were skipped and why. A failing test stops
  the command: don't push.
- If the change is fork tooling (`.rasoi/`, the workflow, this file), keep
  `.rasoi/README.md` true in the same commit.

## Steps

1. **See what's here.** `git status --short` and `git diff HEAD --stat`. With
   nothing to commit, skip to step 3: there may be local commits to push.
   `.claude/` is in upstream's `.gitignore`, so a new file under it needs
   `git add -f`.

2. **Commit.** `git add -A`, then a message whose subject says what a person
   sees change. A fix meant for upstream too can use upstream's style
   (`🔗 fix: …`, see `git log upstream/dev`); fork tooling starts `rasoi: `.
   End the message with:

   ```
   Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
   ```

3. **Catch up.** `git fetch origin rasoi-main`, and if it has moved past this
   branch's merge base, `git rebase origin/rasoi-main`. Conflicts stop the
   command: resolve them or report and stop. Never force-push: rasoi-main is
   only ever fast-forwarded (upgrades are merges, `.rasoi/upgrade.sh`).

4. **Push.** `git push origin HEAD:rasoi-main`. If rejected, fetch and rebase
   again rather than reaching for `--force`.

5. **Pull the main checkout.** `git worktree list --porcelain | head -1` names
   it. `git -C <it> pull --ff-only origin rasoi-main`, unless it is not on
   `rasoi-main` or has local changes in the way; then say so and leave it.

6. **Name the build.** `gh run list -R abhishek4747/LibreChat --branch rasoi-main --limit 1`
   shows the image build the push started. Don't wait for it.

## Report

One short paragraph: the commit subject, the sha now on `origin/rasoi-main`,
the image it will build (`ghcr.io/abhishek4747/librechat:<.rasoi/BASE>-<sha7>`)
and its run, whether the main checkout fast-forwarded, and which checks ran or
were skipped. Deploying that image is a separate step, in rasoi-labs:
`ops/scripts/chat/docker-compose.yml`'s `image:` line and a re-run of
`setup-chat.sh` on the box.
