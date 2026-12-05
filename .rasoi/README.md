# rasoi's LibreChat

This fork exists to build the LibreChat image that runs as Rasoi AI at
rasoi.io/chat (deployment: `ops/scripts/chat/` in rasoi-labs). It is upstream
plus as few patches as possible, and every patch that isn't about rasoi itself
is meant to go upstream and then disappear from here.

## Branches

| | |
| --- | --- |
| `rasoi` | **What runs.** An upstream release tag, one scaffolding commit, then our patches. The fork's default branch. Rewritten on every upgrade, so pull with `--rebase` or reset. |
| `upstream-pr/<topic>` | One fix for upstream, branched from `upstream/dev`, never from `rasoi`, and opened as a PR against `dev` (upstream's CONTRIBUTING.md: all contributions target `dev`). |
| `main`, `dev` | Left as they were at fork time and **never pushed**: a push to either would run upstream's workflows here. |

`.rasoi/BASE` names the upstream tag `rasoi` sits on. The scaffolding commit
(subject `rasoi: fork scaffolding…`) removes upstream's workflows and adds
`.github/workflows/rasoi-image.yml` and this folder; `upgrade.sh` regenerates
it rather than rebasing it, so upstream changing a workflow never conflicts.

## A patch

A change to this folder or the workflow is not a patch: amend it into the
scaffolding commit (`git rebase -i` and `fixup`), or `upgrade.sh` will try to
cherry-pick it onto a scaffolding that already has it.


Commit it on `rasoi`, one concern per commit, with a subject that says what a
person sees. If it would make sense to any LibreChat operator, also open it
upstream from an `upstream-pr/` branch (`git cherry-pick` across, adjust); once
upstream releases it, the next `upgrade.sh` drops ours as an empty cherry-pick
(`git cherry-pick --skip`).

## Shipping an image

```bash
git tag v0.8.9-rasoi.2 && git push origin v0.8.9-rasoi.2
```

The `rasoi image` workflow builds `Dockerfile` (target `node`, linux/amd64) and
pushes `ghcr.io/abhishek4747/librechat:v0.8.9-rasoi.2`, in about six
minutes. Then rasoi-labs' `ops/scripts/chat/docker-compose.yml` names that tag
and `setup-chat.sh` is re-run on the box. A manual run of the workflow on any
branch pushes `:rasoi-<sha>` instead, for trying before tagging.

## Upgrading upstream

```bash
.rasoi/upgrade.sh v0.9.0
```

It builds `rasoi-next` and prints the remaining steps. Read upstream's release
notes for `librechat.yaml` version changes before deploying.

## Remotes

`origin` is this fork; `upstream` is danny-avila/LibreChat with its push URL set
to `DISABLE`, so nothing is ever pushed there by accident — upstream only ever
hears from us through a pull request.
