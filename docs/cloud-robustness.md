# Feega Cloud: classes of "this repo does not open"

A fix for one repo is the wrong unit. Each failure below belongs to a class, and a class has a signal, a root cause and one generic defense. The code holds the classes in one table, `FAILURES` in `src/lib/cloud/client/failure-class.ts`; this page says why each exists.

Where a class is handled, "status" says how: **table** (a row in a table, one place), **patch** (a fix for a named package), **warn** (the user is told before or after), **none**.

## How a failure travels

1. `preflight.ts` reads `package.json`, lockfiles, `.nvmrc`, scripts and dependencies before the VM boots and logs `note:` and `warning:` lines.
2. A step that fails raises a `StepFailure` (`step-failure.ts`): the step, the command, the exit code and the last ten lines.
3. `failureReportOf` (`failure-class.ts`) maps the message and the log tail to a class and a one-line hint. The failure screen shows `<command> exited with <code>. <hint>`; the log below it has the lines.
4. `usage().failed()` sends `error_webview` with `area: cloud`, `error_class: <class>`, `action: <step>`. The admin usage page already groups `error_webview` rows by class, so the top failing classes are there with no server change.

## Classes

| class | signal | root cause | generic defense | status |
|---|---|---|---|---|
| `vendor_asset` | `vendor/pnpm-pack.bin is not served here (HTTP 404)` | The Vivari runtime lazy-loads package managers and tools from `/vendor/...`. Only `npm-pack.bin` is served. | A test lists every `vendor/` path the kernel worker names and fails when one is unclassified or a package manager pack is not in `static/vendor` (`src/lib/cloud/vendor/vendor-assets.test.ts`). | built in `prebuild`, build fails if absent |
| `wasm_binding` | `[rolldown] Downloading @rolldown/binding-wasm32-wasi ... on WebContainer`, then the vendor 404 | A napi-rs package finds no wasm binding, assumes WebContainer and runs `pnpm i` itself. Vite 8 loads its config through rolldown. | `WASM_BINDINGS` table: after install the binding is installed with npm into the folder the loader looks in (`/tmp/rolldown-<version>`). | table, one row (rolldown) |
| `native_binary` | `Could not load the "sharp" module`, `node-gyp`, `.node` | A dependency ships a native binary the browser VM cannot run. | `NATIVE_IN_VM` in `lockfile.ts` drops the `resolved` of esbuild, rollup, lightningcss and bcrypt so the VM serves its wasm build. Next uses `@next/swc-wasm-nodejs` (`nextjs.ts`). Tailwind 4 oxide runs as WASI (fork fix 1). Everything else is a `preflight` warning from `UNUSABLE_DEPENDENCIES`. | table plus patch; sharp unverified |
| `peer_conflict` | `ERESOLVE` | npm is stricter than the lockfile of the repo's own manager. | `install()` retries once with `--legacy-peer-deps`. | patch |
| `package_manager` | `EUNSUPPORTEDPROTOCOL`, `workspace:` | Cloud installs with npm. pnpm and Yarn workspaces and `workspace:*` ranges need their own manager. | `preflight` says the lockfile is ignored (pnpm, Yarn, Bun), that workspaces install the root only, and names every `workspace:` dependency as a warning. | warn; no install path for workspaces |
| lifecycle (`framework_sync` and silent) | `svelte-kit sync exited with 1` | `--ignore-scripts` is always on, so `prepare` and `postinstall` never run. Sync is run by hand. | `syncToleratedBy`: a failed sync does not stop the open when the repo's own `prepare` has `|| ...`. `preflight` notes scripts that generate code (`prisma generate`, `patch-package`, `graphql-codegen`, `panda codegen`, `openapi-typescript`, `paraglide-js compile`). | table plus warn |
| `node_version` | `EBADENGINE`, engine range | The VM runs Node 24 (`VM_NODE_MAJOR`). A repo that asks for more (`engines`, `.nvmrc`) breaks. | `preflight` warns when the minimum major is above the VM's. A lower range is silent. | warn |
| `network` | `Failed to fetch https://dl.deno.land/...`, CORS | A dependency downloads a binary from a host that does not send CORS headers. The registry works. | `NETLIFY_DOWNLOADER` is patched so Deno is skipped. The class is named in the failure. | patch for one plugin, rest warn after |
| `env` | `MissingPublishableKeyError`, `DATABASE_URL`, TCP refused | The app needs keys or a database. A browser tab opens no TCP connection. | `envNoticeOf` (placeholders in `.env.example`), `preflight` names TCP database drivers (pg, mysql2, mongodb, mongoose, ioredis, redis, prisma). | warn |
| `memory` | `Array buffer allocation failed`, tab killed | Big trees and `node_modules` snapshots exhaust a phone tab. | `memory-budget.ts` (tight on iOS and 4 GB devices keeps no dependency snapshot), `crash-trail.ts` (a killed tab is reported and the next load shows the memory screen). | patch |
| `config` | `failed to load config from ...` | A framework or Vite config throws in the VM. | `firstStart` stops the open on the line instead of waiting. | patch |
| `dev_server` | `the dev server did not answer on port`, `Feega exited` | The dev server exited or never listened. Many causes underneath. | `devServerUp`, `watchExit`; the class falls back to the lines above it in the log. | patch |
| frameworks | see below | Each dev server has its own assumptions. | `nextjs.ts`, `sveltekit.ts`, `PREVIEW_BASE`, the matrix. | per framework |
| service worker and storage | warm open blank, `Service Worker context closed`, stale build | Vivari's worker and OPFS outlive a deploy or a crashed boot. | `stale-storage.ts` wipes on a changed asset version; `bootWithRepair` wipes and retries once; fork fixes 7 and 8. | patch |

### Frameworks

| framework | known state |
|---|---|
| SvelteKit | works; base path, sync, `awaitNoVersion` patch |
| Next | webpack forced, swc wasm linked; `run-p` scripts reject `--webpack` (launcher) |
| Nuxt | `nuxi prepare` as sync; `unifont` font fetches fail in the VM |
| Astro 7 | needs the rolldown seed; sharp unverified |
| React Router and Remix | peer retry; Netlify plugin patched; framework mode needs `basename` |
| Qwik | runs, no styles |
| Gatsby | untested before the net |

### Candidates for the wasm table, not added

A row is added only with a cell that proves it. Packages built with the same napi-rs loader may behave like rolldown (`oxc-parser`, `oxc-transform`, `@oxc-project/*`); none has been seen failing yet.

## Vendor assets

The kernel worker names these paths (`kernel-worker-*.js`, `vendorUrl(...)`):

| path | needed for | served |
|---|---|---|
| `vendor/npm-pack.bin` | `npm` | yes, 2.7 MB, committed |
| `vendor/pnpm-pack.bin` | `pnpm`, `pnpx`, and any package that shells out to pnpm | built by `prebuild` |
| `vendor/yarn-pack.bin` | `yarn` | built by `prebuild` |
| `vendor/corepack-pack.bin` | `corepack`, the `packageManager` field | built by `prebuild` |
| `vendor/tsgo-pack.bin` | `tsc`, `tsgo` | no |
| `vendor/depcache/index.json`, `vendor/locks/index.json` | install snapshots, template lockfiles | no, optional: absence is logged and installs go on |
| `vendor/pyodide/`, `vendor/ruff/`, `vendor/sqlite/sqlite3.wasm` | Python, `bun:sqlite` | no, optional |

Source: the fork `andreabuttarelli/web-runtime` (MIT, forked from `maitrungduc1410/vivari`) builds each asset with `npm run vendor:<name>` (`scripts/vendor-*.mjs`): it downloads a pinned release from the npm registry and packs it into one gzip. The tarball `vendor/vivari-core-*.tgz` contains the runtime only, never these.

Build: `scripts/cloud-vendor-packs.ts` (run by `prebuild`) fetches the fork at a pinned commit (`FORK.ref`), runs its `vendor-pnpm|yarn|corepack` scripts and writes `static/vendor/pnpm-pack.bin` (4.8 MB), `yarn-pack.bin` (1.2 MB) and `corepack-pack.bin` (0.1 MB). Outputs are gitignored and stamped with the ref; a missing pack, or a fork fetch that fails, fails the build with the fork url and ref in the message. The Deploy workflow caches `static/vendor` keyed on the script's hash. `npm-pack.bin` stays committed. To change a version, bump `FORK.ref`.

## Preflight rules

All in `src/lib/cloud/client/preflight.ts`, one table per concern: `OTHER_LOCKFILES`, `UNUSABLE_DEPENDENCIES`, `SCRIPT_TOOLS`, `SKIPPED_GENERATORS`, `WASM_BINDINGS`. A new case is a row.

## Matrix

`scripts/cloud-matrix-repos.mjs` lists 31 public repos (and two private ones that the nightly skips), each tagged with the classes it guards; a test fails when a class has no public repo. `scripts/cloud-matrix-all.mjs` opens each, cold then warm, and writes `summary.md`. `.github/workflows/cloud-matrix.yml` runs it nightly and on demand on Chromium, adds the table to the run summary and uploads it; it gates nothing.

Run locally: build the app or start `vite dev` on a free port with `CLOUD_INVITES=test@dazero.co` and a random `FEEGA_CLOUD_SECRET` on the command line, then `BASE=http://localhost:<port> node --env-file=<env> scripts/cloud-matrix-all.mjs`. `ONLY=a/b,c/d` narrows it. See `cloud-repo-matrix.md` for results.
