# Cloud journey

A change to Feega Cloud (`src/lib/server/cloud-sandbox/`, `src/routes/api/cloud/`, `npx/`, `relay/`, the editor in `inspect/`, the phone code in `mobile/src/cloud` and `mobile/src/editor`) does not reach production without a green table from this command.

```bash
JOURNEY_TEMPLATE=h npx vite-node scripts/cloud-journey/index.ts
```

`JOURNEY_TEMPLATE` is the letter of the template in `feega-base-0-9-1-<letter>`. A full template name works too, with its tarball in `JOURNEY_HOST_PACKAGE`. `JOURNEY_ONLY=1,2,16` runs some journeys. `JOURNEY_HOLD_MIN=30` keeps the rig up after the run, for looking by hand. `JOURNEY_ONLY` also sets the order. `JOURNEY_STOP_ON_SETUP=yes` ends the run at the first journey that failed before testing anything. The table starts with the served commit, the machine host version and the load average. The exit code is non-zero unless every journey passes. A journey that did not run is never green.

## What it uses

| Piece | Real or fake |
|---|---|
| Web app | The production build (`adapter-vercel` output), production flags, on localhost |
| Database | Local Supabase with every migration, plus `docs/runbooks/agent37-switch-on.sql` |
| Machines | Real Agent37 machines on the template under test, tagged `feega-journey`, named `fj-`, never `fs-` |
| Relay | The build production runs (`PRODUCTION_RELAY_COMMIT` in `paths.ts`), not `origin/main` |
| Tunnels | Three cloudflared quick tunnels (app, relay, Supabase storage), closed at the end |
| GitHub | Local fake over bare repos, seeded from a small public repo. Writes never leave the machine |
| Browsers | Playwright Chromium 1440 and WebKit 390 touch |
| Phone | The real `mobile/src/cloud/open.ts` and `mobile/src/editor/session.ts` |

The `fs-`/`fj-` rename and the tag swap sit in `namespace.ts`: the product reaper stops every `feega-sandbox` machine it does not track, and the owner's machine is one of them.

## Limits

Cost cap 1.50 USD per run (`JOURNEY_COST_CAP_USD` changes it), counted in whole billed minutes; reaching it removes every machine. At most 2 machines run at once. Both are enforced in `agent37-world.ts`. Every machine is removed at the end, also on failure. Telemetry is off (`FEEGA_TELEMETRY=0`, `DO_NOT_TRACK=1`) on the host and the machine.

## Template upgrade

`upgrade.ts fresh|keep|normal|untouched` tests a new image against `feega-base-0-9-1-k`: `fresh` is a new project on it; `keep` is a k project with chat, `.env` and two edits through a same-image reopen, a direct stop, two rebuilds and one old disk the fake world refuses to read; `normal` is the product's stop before the switch; `untouched` is a project with no edits.

## Known differences from production

- Production runs the relay build of 15/12/2026 (`988982ce6`). `origin/main` has more (fallback traffic cap, p2p signalling, seal by default, operator signing keys, visitor assets, host attach). Deploying the relay changes what the journeys prove.
- The repository migrations do not allow `agent37` in `cloud_sandboxes_provider_check`. A database built from them refuses every open. Production has the switch-on SQL applied by hand.
- GitHub is a fake. Private repositories and write permission are the fake's, not GitHub's.

## Tunnels between runs

`openTunnel` keeps one cloudflared quick tunnel per name in `tunnels.json` and reuses it while its process lives. A run never opens a tunnel per journey: trycloudflare answers 429 after a burst of new ones from one address. `tunnels-up.ts` opens the three and retries every 15 minutes for two hours. `JOURNEY_CLOSE_TUNNELS=yes` closes them at the end of a run, and `tunnels-down.ts` closes them by their own process ids.

## Edit matrix without a machine

`offline-edits.ts` boots a local relay and the built host (`npx/dist/cli.cjs`, run `node build.mjs` in `npx/` first) on a public template clone and runs `DESKTOP_EDITS` (Chromium 1440) and `PHONE_EDITS` (WebKit 390 touch) as a member visitor in Cloud mode. Each edit is checked in the source on disk, and again after the host restarts. `ONLY_EDITS="undo,redo"` runs some, `EDIT_TRACE=1` prints the questions the editor asked. Journey 17 runs the same tables on a real machine.

## The served build

`buildApp()` rebuilds when `git rev-parse HEAD` plus a hash of `git diff HEAD` over the source paths differs from `<scratch>/vercel/built-from`, and prints `app build: source <commit>+<hash>, built|reused`. Before 24/12/2026 it reused any `.vercel/output`, so runs served old code. Do not merge dev while a build runs, and kill a run by its own process id, then check no process path holds the worktree name before starting the next: a leftover app on port 5601 serves old code (the rig refuses to start on a held port).

## Public repositories

Work in progress of a public repository goes to a private copy (`cloud_saved_work.archive_path`), never to `refs/feega`. Journeys 2, 24 and 25 read the copy and the fake GitHub's refs.

## Journeys that wait

Journeys 8, 18 and 36 take five to fourteen minutes: the idle window and the warning lead are constants in `limits.ts`, not settings. Run one rig at a time: runs rebuild `npx/dist` and share ports 5601 to 5603.
