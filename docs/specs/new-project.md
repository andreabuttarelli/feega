# New project: ask, pick a look, build

Status: screens only, scripted data, flag off. Code in `packages/home-ui/src/new-project/`.

## Moments

1. Ask: one composer, four example chips, "Start from" (A new look, Figma, Penpot), Options at the edge.
2. Pick a look: three live samples made by sub agents, or the imported design system. A click opens one large, desktop and phone side by side.
3. Build: plain progress line, details on demand, then the editor opens on the first page.

State machine: `machine.ts` (`Moment`, `reduce`). Controller: `flow.ts` (`createFlow`). Views: `ask-view`, `looks-view`, `build-view`.
Flag: `localStorage["feega.newProjectFlow"] = "1"`, default off. When on, `desktop/src/renderer/renderer.ts` shows the flow instead of the old form. "Ready template" falls back to the old form.

## Ports the real sub agents implement (`model.ts`)

- `LookMaker.make(request, round, slots, onEvent)`: emits `working {slot, agent{role, doing, step, steps}}` then `ready {slot, look}` for the slots asked. Agents are named by role (Type, Colour, Layout), shown as ball avatars with eyes.
- Slot rule (`slots.ts`, tested): slot 0 is always `Clean` with a fixed brief (shadcn spirit: neutral ground, one sans, 1px lines, radius 8 to 10, near-black button, one restrained accent). Slots 1 and 2 are free and must differ from Clean and each other. "Three more" asks only for slots 1 and 2. `change(look, words, slot, onEvent)` redoes one slot.
- `DesignImporter.read(source, link, request)`: returns `Imported {look, found[], missing[]}`. `missing` is said plainly in the UI.
- `Agents.installed()`: installed agents. Empty means the connect card plus ready templates.
- `Builder.build(plan, onLine)`: `BuildPlan {request, look, options, source}`, lines `{text, detail, step, steps}`.
- Scripted versions: `scripted.ts`, fixtures in `fixtures.ts` (Nocturne and bakery dashboard: Clean plus a pool of four free looks each). They must be replaced, not extended.

A `Look` is the unit crossing the boundary: palette (7 colours), two fonts, weight, tracking, radius, sample copy. Plain data, no framework types.

## What the scaffold already gives

`cli/lib/scaffold` (`scaffoldProject`): stack (`Stack`), template sections from the library (`TEMPLATES`), files, plugin hook (feega-source-map), install, `Step` progress. Desktop calls it through `desktop/src/main/project-creator.ts`; the web host through `inspect/src/host/home/landing.ts` (`POST /home/api/create`).
Smart defaults (`defaults.ts`): framework from the request (dashboard: React, blog or portfolio: Astro, else Next.js), folder Documents, name from the request (a proper noun wins). The old `NewProjectAsk` still fits: `stack` maps from `Framework`, `template` from the brief. The flow needs one new step after scaffold: write the look as tokens, then ask the agent for the first page.

## How tokens are written

CSS custom properties in the project stylesheet; the Tokens tab reads them (`packages/live-edit/src/css-tokens.ts`, `design-system.ts`). Kinds: color, font, size, radius, spacing, shadow (`import-kinds.ts`). A `Look` maps to: 7 colour tokens, 2 font tokens (`--font-display`, `--font-body`), `--radius`. In a React project `shadcn.ts` writes shadcn's own names instead (`--background`, `--foreground`, `--primary`, `--card`, `--muted`, `--border`, `--ring`, `--radius`...) so shadcn components fit. Font files must be added to the project (Google Fonts link or `@fontsource`).
Previews here use six bundled families (`desktop/src/renderer/fonts/looks`, about 260 KB). Real looks need either a bigger bundled set or a font preview source allowed by the renderer CSP (`font-src 'self'` today).

## Figma and Penpot

- Figma: `src/lib/server/figma` (`figma-tokens.ts`, `port.ts`: styles and local variables through Composio), reviewed in the editor by `packages/live-edit/src/token-import.ts` (`diffTokens`: add, update, skip). `figma-import.ts` in the extension host drives it.
- Penpot: PR #4361 (open, `penpot-integration`): `inspect/src/host/penpot/*` (client, credentials, file outline), `packages/live-edit/src/penpot-tokens.ts`, `PenpotImport.svelte`; token names move to `packages/live-edit/src/token-names.ts`.
- `DesignImporter` wraps both and returns the same `Imported`. `missing` comes from the review skips (no shadows, font not found). Blocked on #4361 merging.

## Cloud and desktop

Desktop: `packages/home-ui` views run in the Electron renderer; ports live in the main process (agent runs, scaffold, Figma and Penpot access with local credentials).
Cloud (`src/routes/app/new/+page.svelte`, Svelte): not wired. It should mount the same views through `src/lib/cloud/client/shell.ts` and implement the ports with `/api/v1` calls; sub agents run in the machine, not the browser. The inspect web home (`home-html`) is not wired either.

## What costs credits

Three look makers per round (a "three more" is a second round, "change with words" is one agent turn), the import read (one agent turn, no model call for the token parse itself), the first page build. Show the cost before "three more" only if it is more than one turn. Free: templates, options, importing tokens without the agent step. No agent installed: nothing is spent, and the templates path stays open.

## Order of PRs

1. This PR: screens, scripted ports, flag off.
2. `LookMaker` with real sub agents (desktop), fixture contract tests.
3. Tokens writer plus `Builder` (scaffold, tokens, first page on desktop and phone frames, open the editor).
4. Figma `DesignImporter`; after #4361, Penpot.
5. Cloud mount and `/api/v1` ports.
6. Flag on for new users, then remove the old form. Docs in `web-docs/` ship with step 6.

## Not done here

The editor arrival (first page on desktop and phone frames, Tokens tab, agent in the chat) is not rendered by this PR. Fonts for non-bundled families. Telemetry events.
