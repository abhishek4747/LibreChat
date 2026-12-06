# rasoi's LibreChat

This fork exists to build the LibreChat image that runs as Rasoi AI at
rasoi.io/chat (deployment: `ops/scripts/chat/` in rasoi-labs). It is upstream
plus as few patches as possible, and every patch that isn't about rasoi itself
is meant to go upstream and then disappear from here.

## Branches

|                       |                                                                                                                                                                                                                                        |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rasoi-main`          | **Every custom change, and what the image is built from.** An upstream release, our patches on top, and each later upstream release merged in. The fork's default branch. Only ever fast-forwarded: never rebased, never force-pushed. |
| `upstream-pr/<topic>` | One fix for upstream, branched from `upstream/dev`, never from `rasoi-main`, and opened as a PR against `dev` (upstream's CONTRIBUTING.md: all contributions target `dev`).                                                            |
| `main`, `dev`         | Left as they were at fork time and **never pushed**: a push to either would run upstream's workflows here.                                                                                                                             |

`.rasoi/BASE` names the upstream release `rasoi-main` was last brought up to.
Upstream's own workflows are deleted on `rasoi-main` and stay deleted across
upgrades; `.github/workflows/rasoi-image.yml` is the only one. The local static
checks therefore skip comparing the removed upstream workflow's trigger filters
when `.rasoi/BASE` and the Rasoi image workflow are present. All other local
checks, including the design-rule suppression audit, still run.

## A change

Commit it on `rasoi-main` (or a branch cut from it), one concern per commit,
with a subject that says what a person sees, and land it with **`/pp`**, the
fork's own command ([.claude/commands/pp.md](../.claude/commands/pp.md)): it
checks, commits, pushes to `origin/rasoi-main` and pulls the main checkout.
`.claude/` is in upstream's `.gitignore`, so a new file there needs `git add -f`.

If the change would make sense to any LibreChat operator, open it upstream too:
a branch `upstream-pr/<topic>` off `upstream/dev`, the commit cherry-picked
across and adjusted, a PR against `dev`. When upstream releases it, the next
upgrade merges their version over ours, usually as a conflict that resolves to
their side.

## The image

Every push to `rasoi-main` builds `Dockerfile` (target `node`, linux/amd64) and
pushes, in about six minutes:

- `ghcr.io/abhishek4747/librechat:<BASE>-<sha7>`, e.g. `v0.8.9-c464605`, the
  name to deploy, since it never moves;
- `ghcr.io/abhishek4747/librechat:rasoi-main`, always the newest.

A newer push cancels a build still running. A tag `v<upstream>-rasoi.<n>` also
builds, under its own name, for a release worth naming. A manual run of the
workflow on any other branch pushes `:rasoi-<sha>`, for trying before landing.

Deploying is in rasoi-labs: `ops/scripts/chat/docker-compose.yml` names the
image and `setup-chat.sh` is re-run on the box.

## Upgrading upstream

```bash
.rasoi/upgrade.sh v0.9.0
```

It merges that release into `rasoi-main`, keeps upstream's workflows out, moves
`.rasoi/BASE` and commits, or stops on a conflict and says where. It pushes
nothing: build and try it, then `/pp`. Read upstream's release notes for
`librechat.yaml` version changes before deploying.

## Checkouts and remotes

`~/Work/LibreChat` is the main checkout, on `rasoi-main`; upstream PR branches
get worktrees beside it (`~/Work/LibreChat-pr`). `origin` is this fork;
`upstream` is danny-avila/LibreChat with its push URL set to `DISABLE`, so
nothing is ever pushed there by accident: upstream only ever hears from us
through a pull request.

## What rasoi.io's /chat relies on here (6 December 2026)

- `interface.customStylesheet` links an operator stylesheet after the app's
  (`packages/api/src/html/stylesheet.ts`); rasoi.io's `/css/chat-frame.css` hides
  the wide-screen sidebar while `/chat` frames LibreChat. Upstream candidate.
- `ThemeProvider` repaints on a `storage` event for `color-theme`, so the frame
  follows rasoi.io's dark mode live. Upstream candidate.
- The new-chat screen (rasoi-labs ROADMAP PLAT16): `interface.landingIcon` draws
  one mark on the welcome whichever model spec is chosen (`Chat/Landing.tsx`; an
  agent keeps its avatar), `interface.composerPlaceholder` replaces "Message
  <model>" for a spec chat (`hooks/Input/useTextarea.ts`), and
  `interface.rasoiStarters` names rasoi.io's suggestions, drawn under the
  composer by `Chat/Input/RasoiStarters.tsx` through `ChatPane`'s
  `startersBelow` slot, in Just you (where a chat always is), falling back to a
  spec's `conversation_starters`. The first two are upstream candidates.
- `OPENID_BACKCHANNEL_LOGOUT` adds `POST /oauth/openid/backchannel-logout`
  (`packages/api/src/auth/openid/backchannel.ts`): a logout token from the
  provider retires every token of that subject, as a password reset does, and
  deletes its refresh sessions. rasoi.io's `/oidc` sends one on sign-out.
  Upstream candidate (sessions are ended per subject, not per `sid`).

## Central AI runtime

`interface.rasoiUsage: /api/ai` puts a usage ring at the top of the left rail's
bottom tools (a row in the phone drawer), drawn with LibreChat's own composer
gauge; it opens a card (`client/src/components/Nav/RasoiUsage.tsx`) with the
person's weekly limit, credits and two links, *Usage & limits* (the context's
`pages.usage`) and *All my requests* (`pages.requests`, every space's;
`pages.projects` from an older platform). rasoi.io keeps one allowance per
person, spent in Just you and every family, so there is nothing to switch: the
*usage source* list it had (Just you, each family, a "Your own API key" row
marked Soon) was removed on 6 December 2026. It reads `GET <prefix>/context`
and `GET <prefix>/usage`, both on the platform's own origin and session, so
family permissions and quota calculation keep one source. It is optional and accepts only a same-origin path.
`interface.rasoiPanel`, the framed panel it replaced (December 2026), is still
accepted so an older config parses, and ignored.
All provider traffic is configured as the `Rasoi` custom endpoint to the
Rasoi AI runtime. `X-Rasoi-Token` carries the signed-in OIDC access token; the
runtime resolves its actor through the platform. LibreChat receives only the
internal service credential, never a provider key. See rasoi-labs
`services/ai/README.md` for the coordinated deployment and quota policy.
