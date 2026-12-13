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

## The session bar

The bottom bar always shows:

- the branch you are on;
- **N changes · M files**, counting the files that differ from how the session found them;
- the state: **On Feega session** after the first edit, **Applied** once you apply;
- **Changes**, which opens the Changes tab, **Apply** and **Discard all**.

Without a git repository the bar says **No git** and offers only **Changes**.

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

The session is separate from the Changes tab's commit area, which commits your working tree. Apply is the quick way to commit exactly what Feega did. See [Commit and push](/editing/commit-and-push/).
