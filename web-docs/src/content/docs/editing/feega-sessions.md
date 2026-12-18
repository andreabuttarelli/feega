---
title: Feega sessions
description: Every edit is saved as a git commit off your branch. Apply them to your branch or discard them all.
sidebar:
  order: 10
---

In a git repository, Feega keeps a session. Every edit, undo, redo and discard, and every file an agent writes through MCP, becomes one commit on a private ref, `refs/feega/sessions/<id>`.

Your files still change on disk, so your dev server reloads as before. Your checked-out branch, your index and your staged files are never touched. Feega does not use `git stash`, `git reset --hard` or `git clean`.

```sh
git log refs/feega/sessions/<id>
```

## The session menu

The branch selector at the top of the Changes tab in the right bar shows the branch you are on. The Changes tab carries a badge with the number of pending changes. Long branch names are cut in the middle; hover for the full name. Its menu opens with **This session**:

- **N changes · M files**, counting the files that differ from how the session found them;
- the state: **On Feega session** after the first edit, **Applied** once you apply;
- **Apply**, **Discard all** and **Changes**, which opens the Changes list. Both buttons are off when nothing is pending.

Without a git repository the menu says **No git** and offers only **Changes**. The bottom bar holds only Design and Navigate and undo and redo.

## Where your edits go

The same menu has **Where my edits go**, which sets where your own edits, the ones you make by hand in Feega, land. It does not change where [agent runs](/more/ask-your-agent/) work: they always use their own worktree.

- **Current branch** (default): edits change the files of your checked-out branch, with the session described above.
- **Separate worktree**: edits go to a Feega worktree on a new branch, `feega/edit-<id>`, based on your current commit. It lives in `.feega-worktrees/<id>` beside your project. Your branch, your index and your uncommitted work are never touched. The preview runs from the worktree: Feega restarts the dev server there, and installs dependencies once if the worktree has none.

The setting `feegaInspect.editDestination` is the default for new projects. The bar remembers the choice per project.

The worktree menu is disabled, with the reason, when the folder is not a git repository or HEAD is detached (merge and pull request need a branch). Your uncommitted changes are not in the worktree, because it starts from the last commit; Feega says so.

### Switching

Switching moves nothing. Edits already made stay where they are until you merge or discard them, and Feega asks first when there are any. A worktree with edits keeps its endings in the menu while edits go back to the current branch. Switching clears the in-memory Undo history; your files and the session commits are kept.

### Finishing a worktree

With a worktree, the menu also lists:

- **Open pull request**: asks first (in the menu), then pushes `feega/edit-<id>` to `origin` and runs `gh pr create`. Needs the [GitHub CLI](https://cli.github.com) signed in; if it is missing or signed out, or there is no `origin`, nothing is pushed and Feega says why. The worktree stays; the menu links to the pull request.
- **Merge into <branch>**: asks first, because it changes your branch. Then commits what is in the worktree, merges it with `--no-ff` into the branch you started from, then removes the worktree and its branch. On a conflict Feega stops, names the files, aborts the merge so your branch is as it was, and keeps the worktree. The same happens if you have uncommitted changes in a file the merge touches.
- **Discard worktree**: asks first (in the menu), then deletes the worktree and its branch. A branch already pushed stays on the remote.

Discard all, Merge and Discard worktree never run on one click: the menu turns the row into a question with **Cancel** (focused) and a red confirm button. **Escape** cancels.

While Feega creates a worktree, restarts the dev server, merges or pushes, the clicked row shows a spinner and what it is doing, the other rows are off, and the branch button spins. A second click is ignored. If it fails, the reason appears in the menu.

After an ending, edits go to the current branch again. Pick the worktree again for a new one.

### After a restart

Feega resumes the same worktree and its session. If the folder was deleted outside Feega, it says so and edits go to your current branch.

### For your agent

Every action of the branch menu is a tool of the Feega MCP server, and of the agents inside Feega: `feega_edit state`, `feega_edit set_destination`, `feega_session apply`, `feega_session discard`, `feega_edit open_pr`, `feega_edit merge` and `feega_edit discard_worktree`; `feega_changes` lists the edits. They run the same code as the menu, including the guard against a second request.

An agent never discards, merges or pushes on its own. Those four tools open the branch menu with **Agent wants to ...** and the same Cancel and confirm buttons, and wait up to five minutes. If you cancel or do not answer, the tool returns `cancelled` and nothing changes.

## Agent runs

When you approve an agent's work from [Ask your agent](/more/ask-your-agent/), it is recorded as one checkpoint titled `Feega by agent: ...` with a `Co-authored-by` trailer naming the agent, and Apply repeats that trailer in your commit.

## Undo

Undo puts back the content from before that edit, in the files the edit touched. It is recorded as a new commit on the session ref. Nothing is rewritten.

## Apply

**Apply** commits the session's changes onto your current branch in one commit, with a summary message that lists the edits, and ends the session. The next edit starts a new one. Your pre-commit hooks run, and a failing hook leaves the session as it is.

Apply never includes your own work. A file stays out of the commit, uncommitted in your working tree, when:

- it had uncommitted changes of yours when Feega first edited it;
- you changed it after Feega's last edit;
- you have staged changes in it;
- its content in git changed since the session began.

Feega tells you which files it left out and why.

## Discard all

**Discard all** asks first. It then restores every file Feega touched to how it was when Feega first touched it, and removes files Feega created. A file that already had your uncommitted changes goes back to your version, not to the last commit. Files you changed after Feega's last edit are left alone and named.

The discard is a step in the Changes list and a commit on the session ref. Undo brings the edits back.

## Uncommitted work of yours

When Feega first edits a file that has uncommitted changes, it warns you once. The edit goes ahead on top of your version. Your version is saved as its own commit on the session ref, so Discard can restore it, and Apply leaves the file for you to commit.

## Not a git repository

Feega warns once that edits are not checkpointed. Editing, Undo and the Changes list work as before.

## Commit and push

The session is separate from the Changes list's commit area, which commits your working tree. Apply is the quick way to commit exactly what Feega did. See [Commit and push](/editing/commit-and-push/).

## Feega settings are never discarded

Your `.feega/` folder (agents, swarm, flows, design settings) is not part of Discard all or Revert: they never delete or rewrite it. If it changed, the Changes list shows it apart, under **Feega settings**.

Feega also copies `.feega/` before every action that can lose files (Discard all, Revert, switching branch, removing a worktree, applying an agent run) and a couple of seconds after each settings change. Copies go to `.git/feega-backup/` in the project and to `~/.feega/backups/<project>/`, which survives even if the repo is wiped. The last 50 are kept. **Restore Feega settings**, at the bottom of the Changes list, lists them and restores one; the current state is copied first.

While `.feega/` is not committed, the Changes list suggests committing it. Feega never commits it for you.

