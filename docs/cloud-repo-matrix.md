# Feega Cloud repo matrix

Runs 2026-12-01/02, local `vite dev` on :5199, `@vivari/core` 1.3.8, dev with #2919 (iOS reload), #2920 (per-open VM), #2943 (Tailwind scanner). Playwright 1.65: Chromium, WebKit, WebKit with the iPhone 14 profile.

## How it was driven

- Entry: the real deep link `/app/cloud/open?repo=<owner/name>`, same client code as production.
- Auth: a local, uncommitted patch in `src/hooks.server.ts` returns a fake user when `import.meta.env.DEV && FEEGA_MATRIX_EMAIL` is set, with `CLOUD_INVITES` set to the same address. Not committed, not pushed. No GitHub grant, so public repos come from `codeload.github.com`.
- Private repos (`traidue.com`, `andreabuttarelli.com`): Playwright answers `/api/cloud/repo` with the tarball fetched in Node via `gh auth token` (GET only).
- Cold: fresh browser context (empty IndexedDB/OPFS). Warm: second page in the same context after the first closed (dep cache may hit).

## Matrix

Run 2026-12-02 on dev with #2943 (Tailwind scanner fix), local `vite dev` on :5199. Each cell checks three things, not only phase `ready`: the editor frame has content and CSS, the app frame has a non-empty body, and the app's elements carry computed styles. Time is from open until editor and app both rendered.

| repo | chromium cold | chromium warm | webkit cold | webkit warm | iPhone 14 cold | iPhone 14 warm |
|---|---|---|---|---|---|---|
| andreabuttarelli/traidue.com | ok 79s | ok 55s | ok 113s | ok 76s | ok 113s | ok 76s |
| andreabuttarelli/andreabuttarelli.com | ok 19s | ok 13s | harness | harness | ok 19s | harness |
| sveltejs/realworld | ok 44s | ok 22s | ok 43s | ok 35s | ok 34s | ok 32s |
| mattjennings/sveltekit-blog-template | npm fails | - | npm fails | - | npm fails | - |
| bradtraversy/react-crash-2024 | editor ok, app dev server exits | same | same | timeout | same | same |
| bradtraversy/vue-crash-2024 | ok 14s | ok 10s | ok 18s | ok 9s | ok 17s | ok 9s |
| Barata-Ribeiro/vite-vanilla-js-template | editor ok, app dev server exits | same | same | same | same | same |
| bradtraversy/property-pulse | editor ok, app throws in repo code | same | same | same | same | same |
| withastro/blog-tutorial-demo | ok 26s (after #2946) | ok 18s (after #2946) | before #2946 | before #2946 | before #2946 | before #2946 |
| taunoha/nuxt3-boilerplate | ok 47s | ok 27s | ok 77s | ok 41s | ok 81s | ok 35s |
| netlify/react-router-template | editor ok, app dev server stops | same | same | same | same | same |

Cells marked "before #2946" ran with Astro 7 failing on `@astrojs/compiler/sync`; only Chromium was re-run after the fix. Warm after cold on Chromium also failed once each for `react-crash-2024`, `vue-crash-2024` and `blog-tutorial-demo` with `Vivari.boot() did not complete within 60000ms`; `vue-crash-2024` and `blog-tutorial-demo` passed on re-run.

Repos: SvelteKit 2 new (`traidue.com` Kit 2.48 with Tailwind 4, `sveltejs/realworld` Kit 2.52), SvelteKit 2 old (`andreabuttarelli.com` Kit 2.15), SvelteKit 1 (`mattjennings/sveltekit-blog-template`), Vite+React (`react-crash-2024`), Vite+Vue (`vue-crash-2024`), Vite vanilla (`vite-vanilla-js-template`), Next app router (`property-pulse`, Next 14.1), Astro 7 (`blog-tutorial-demo`), Nuxt 3 (`nuxt3-boilerplate`), React Router 8 (`netlify/react-router-template`).

Phases, typical: repo fetch 0.3 s public, 2 to 5 s private; mount 1 to 2 s cold; install 7 to 51 s; Feega start about 0.6 s. traidue.com is slow to its first page (compiles Tailwind, Leaflet, paraglide).

## Failures

| cell | error | cause | ours |
|---|---|---|---|
| traidue.com, every cell, before #2943 | page renders as plain HTML, `app.css` ends in an empty `@layer utilities;` | Vivari `node:wasi` `fd_readdir` writes whole entries only, Rust `read_dir` takes a short buffer for end of directory, so `@tailwindcss/oxide` scanned 3 files of hundreds | fixed by #2943 (patched worker). Upstream fix belongs in `@vivari/core`, 1.3.10 still has it |
| blog-tutorial-demo, before #2946 | `Cannot find module '@astrojs/compiler/sync'` on the preview | Astro 7 has no `@astrojs/compiler`, it ships `@astrojs/compiler-rs`. The source-map plugin threw on every `.astro` file | yes, fixed by #2946: mapping skipped, element picking on `.astro` off until the Rust compiler is supported |
| react-crash-2024, every cell | `RangeError: Maximum call stack size exceeded at nowNs ... Object.hrtime`, `failed to load config from /app/vite.config.js`, dev server exits | Vivari runtime: `performance.now` and `process.hrtime` call each other; the esbuild patch is out of date for Vite 5 | no, Vivari |
| vite-vanilla-js-template, every cell | `Failed to initialize ESLint ... request.startsWith is not a function`, `napi-rs: the wasm environment is being destroyed with 1 queued promise`, dev server exits | `vite-plugin-eslint2` loads an ESLint formatter through a path Vivari's `require` mishandles. The peer conflict is now handled by the `--legacy-peer-deps` retry | no, Vivari |
| react-router-template, every cell | `Dev server stopped`, `the dev server did not answer on port` | `@netlify/vite-plugin` downloads Deno from `dl.deno.land` from the browser: CORS fails, so its edge functions setup throws | no, repo plugin in a browser VM |
| property-pulse, every cell | `Cannot read properties of undefined (reading 'sort')` in `HomeProperties.jsx` | the app needs data or environment (database) that the VM has not got. Editor and CSS fine | no, repo needs its env |
| sveltekit-blog-template, all | `npm error notarget No matching version found for rollup@^3.27.1` | `npm view rollup@^3.27.1` resolves 3.30.0 outside. The VM's npm or registry access returns an incomplete packument | no, Vivari npm |
| chromium warm, 3 of 11 repos | `Vivari.boot() did not complete within 60000ms. The kernel worker never reported ready` | second page right after the first closed. Passed on re-run. Suspect the closed page's workers still holding OPFS handles | unclear, Vivari side most likely |
| webkit: react-crash warm | timeout 300 s, `Service Worker context closed` | intermittent WebKit worker or service worker termination | no, flaky |
| andreabuttarelli.com webkit | `[failed] +250ms` right after the repo fetch | only with the Playwright route that fakes `/api/cloud/repo` for a private repo; traidue.com with the same route passes, public repos pass warm on WebKit. Not reproduced outside the harness | harness suspected, not proven |

## Same tab and other findings

### Same tab, repo A then repo B

Open `react-crash-2024`, then `vue-crash-2024` in the same tab without reloading.

- Before #2920: the Vue repo's `/app/src` held `App.jsx`, `main.jsx`, `pages`, `layouts` from the React repo. Cause: Vivari's VFS lives in OPFS (`vv-vfs`) and outlives the VM, and `once(bootCloudVm)` gave every open the same VM, so the mount merged into A's tree. A fresh VM alone did not help: B still saw A's files.
- After #2920 (merged into dev): each open takes its own VM (previous one torn down, spare from page load used once) and empties `/app` before mounting. B sees only its files.

## Failures

| cell | error | cause | ours |
|---|---|---|---|
| react-crash-2024, every cell | `RangeError: Maximum call stack size exceeded at nowNs ... Object.hrtime ... Object.now`, then `failed to load config from /app/vite.config.js`, `feega: the dev server exited (1)`. Log also: `esbuild-wasm in-process patch did NOT apply ... (version drift)` | Vivari runtime: `performance.now` and `process.hrtime` call each other; esbuild patch out of date for the esbuild in Vite 5 | no, Vivari |
| mattjennings/sveltekit-blog-template, all | `npm error notarget No matching version found for rollup@^3.27.1` | `npm view rollup@^3.27.1` resolves 3.30.0 outside. The VM's npm or its registry access returns an incomplete packument. Repo has only `pnpm-lock.yaml`, so npm resolves fresh | no, Vivari npm |
| vite-vanilla-js-template, all | `npm error ERESOLVE` (eslint 10 vs `eslint-plugin-import` peer `^9`) | Same failure with local npm 11.12.1: the repo's own `package.json` is inconsistent | no, repo. `--legacy-peer-deps` would open it |
| chromium warm: traidue, nuxt, react-router (run 1), andreabuttarelli.com (run 2) | `VivariError: Vivari.boot() did not complete within 60000ms. The kernel worker never reported ready` | Second page right after the first closed. Not reproduced in isolation (vue and nuxt, close after 8 s or 30 s, and two tabs at once all booted). Suspect the closed page's workers still holding OPFS handles under load | unclear, Vivari side most likely |
| webkit: react-router cold (run 1), webkit-mobile: realworld cold (run 1) | `npm: process worker failed to start (worker terminated without an error message)`, page errors `Service Worker context closed` | Intermittent WebKit worker or service worker termination. Passed on re-run | no, WebKit or Vivari, flaky |
| webkit: astro warm (run 1) | timeout after 300 s with no phase | same flake. Passed on re-run | no |
| andreabuttarelli.com warm, webkit and webkit-mobile | `[failed] +250ms` with an empty error | Only with the Playwright route that fakes `/api/cloud/repo` for a private repo, registered a second time for the warm page. traidue.com with the same route passes. Harness suspect | not shown |
| andreabuttarelli.com chromium (run 1), private repos on webkit-mobile (run 1) | `GitHub answered 404`, `TypeError: Load failed` | Harness: `page.route` with a glob missed the request. Fixed with `context.route` and a predicate (run 2) | no, harness |

## Other findings

- WebKit never restored dependencies on the warm open (always `install`). Since #2919, `keepDeps` waits for `requestIdleCallback`, which Safari lacks, so it falls back to a 10 s timer. The harness closes the page about 9 s after `ready`, so nothing is saved. Chromium restores (warm 5 to 25 s versus cold 10 to 38 s).
- Phase `ready` proves neither the editor nor the app: on 2026-12-02 a bad import left the editor blank while the matrix stayed green, and Astro 7, `react-crash-2024`, `vite-vanilla-js-template` and `react-router-template` reach `ready` with a dead app. The matrix now checks the editor frame, the app frame and computed styles.

## Screenshots

Local only, not committed: named `<owner>__<repo>__<browser>__<cold|warm>.png`.
