# Workspaces plan

Decision: `docs/adr/0002-workspaces.md`.

## Phase 1 (this PR)

- Detect a workspace for both layouts, with the `.feega/workspace.json` override.
- Dev servers start lazily; switching parks the previous one.
- Project switcher in the Pages header. The canvas shows the active project's frames.
- Fixtures: a monorepo with 2 apps, 2 sibling repos.

## Later

| Phase | Ticket | What |
|---|---|---|
| 2 | #3769 | Branching Flows across projects, named test states, external Stripe step, Broken branches |
| 3 | #3770 | Link pickers and Checks across projects; Checks reports Broken flow branches |
| 4 | #3771 | Agents see all projects, one worktree per repo, linked PRs, flows as merge contracts |
| 5 | #3772 | Idle stop, per-repo git panel, project paths outside the folder |
