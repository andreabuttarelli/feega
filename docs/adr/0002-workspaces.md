# 0002 A workspace holds several projects in one editor

## Status

Accepted, 2026-12-18. Phase 1 built; later phases in `docs/specs/workspaces-plan.md`.

## Context

A session is one app. `inspectSession` keeps one `workspace`, one `app` (a relative path), one `root`, one `running` dev server. In a monorepo the host refuses with `ChooseApp` and the user picks one app in a dialog; the pick stops the previous server.

Two real layouts need more:

- (a) A monorepo with several apps.
- (b) Separate git repos side by side under a local parent folder, e.g. `app.example` and `landing`, with links from the landing to the app.

Design in one editor needs both open at once, and Flows that start in one project and end in another.

## Decision

### Workspace model

A workspace is the opened folder plus N projects. A project is a runnable app: a name, a path relative to the folder, a framework and the git repo that owns it.

- Detected, not configured. Projects are the apps `appChoicesIn` already finds (up to the scan depth). Layout is `Monorepo` when one repo owns every project, `Siblings` when projects live in different repos under a folder that is not itself a repo.
- `.feega/workspace.json` overrides: `{ "projects": [{ "name": "Landing", "path": "landing" }] }`. It renames, reorders and excludes detected apps. A path that is not a runnable app is dropped. Later phases add `hosts` per project and paths outside the folder.
- One project means no workspace: the editor looks as it does today.
- Each project has its own dev server, its own repo (shared in a monorepo) and its own branch state. Phase 1 follows the active project for branch state; the git panel already binds to the project root.

### Editor UX

No new UI style. The Pages section header gets a project switcher built like the branch menu (a popover with a trigger and rows). Pages, Layers, Properties and the canvas show the active project. Picking a project is the existing `PickApp` message. A first open with several apps starts the remembered project or the first one: no entry point (npx, desktop, VS Code) asks which app any more. The old picker dialog stays only behind the server popover.

### Resources

Lazy and parked. Only the active project is started. A project's dev server starts when first viewed. Switching parks the previous server instead of stopping it, so switching back is instant. Parked servers stop with the session. Idle stop and a cap are phase 5.

### Cross-project Flows (phase 2)

A step whose URL is another project's dev origin, or a production host mapped to a project (`hosts`, e.g. `app.example` to the app project), is driven with Feega's bridge inside that project. Only sites no project owns use the Playwright external shot.

A flow becomes a branching path. Real case: the landing pricing page, "Prova Pro" goes to `app.example`.

- Logged out: app login, then Stripe checkout.
- Logged in and already Pro: a different page, no second payment.

Rules:

- A branch is guarded by a named user state: `logged-out`, `free`, `pro`.
- Test states are a test account or session per state, stored per workspace in the user's machine store, never in the repo.
- Each branch replays under its state and gets pictured.
- Third-party pages (Stripe checkout) are external steps, taken in the provider's test mode.
- A branch that no longer reaches its recorded destination is `Broken`.

### Links and Checks (phase 3)

Link pickers list the pages of every project. Checks flags a link to a route the other project no longer serves, and reports a `Broken` flow branch with the flow and branch named.

### Agents (phase 4)

Agents see every project. A run gets one worktree per repo it touches: two repos, two worktrees, linked PRs. In a monorepo it is one worktree as today. Dependency linking for sibling repos and parent `node_modules` belongs to the worktree dependency fix in flight; this work rebases on it and adds no copy.

Cross-project flows are contracts. Before a run is offered for merge, the flows touching its projects are replayed in its worktrees. A `Broken` branch is told to the agent, which fixes it first. The same replay runs for edits made by hand.

## Consequences

- `chosenApp` returns the workspace folder when it holds several apps, so every entry point opens the workspace. The desktop app picker screen is removed. Cloud sandboxes keep choosing the app from the host (`ProjectChoice.Host`).
- `app` stays the key of a project in the session. No second project concept enters the session; the workspace is a read model on top of it.
- Phase 1 holds one dev server per visited project, which costs memory until phase 5 adds the idle stop.
- Flows saved under `.feega/flows` stay per project in phase 1. Where a cross-project flow lives is decided in phase 2.
