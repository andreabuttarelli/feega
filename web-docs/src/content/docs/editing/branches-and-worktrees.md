---
title: Branches and worktrees
description: See and switch the branch, worktree or commit from the Feega menu and the Changes tab, with the same actions for your agent.
sidebar:
  order: 14
---

The Feega menu (the logo at the top left) shows the current branch. Click it to open the Changes tab of the right bar, where the branch selector sits on top. When HEAD is detached it shows the short commit hash instead. An orange dot means uncommitted changes. The control is hidden when the folder is not a git repository.

It runs the `git` already installed on your machine. No AI is involved.

## The popover

- **Branches**: local branches, most recently committed first. Type to filter. Click one to switch. Type a name that does not exist to see **Create `name` from `branch`**, which creates it from the current HEAD and switches to it.
- **Worktrees**: every worktree of the repository, with its branch. Click another one to open it in Feega. Where the host cannot switch folders, the rows are disabled: run `npx feega` in that folder instead.
- **Recent commits**: the last 20 commits of the current branch, with message, author and time. Click one to check it out. This leaves a detached HEAD: Feega says so, and new commits belong to no branch until you create one.

After a switch the preview reloads and the Changes list refreshes.

## What is refused

| Action | With uncommitted changes |
|---|---|
| Switch branch | Refused |
| Check out a commit | Refused |
| Create a branch | Allowed: your changes come along untouched |
| Open a worktree | Allowed: it does not touch this tree |

A refusal names the number of changes and offers **Commit first**, which opens the Changes list with the commit area open, or **Cancel**. Untracked files count as changes.

Feega never stashes, resets, discards or force-checks-out, and this panel never deletes a branch or a worktree. When git itself refuses, for example a branch already checked out in another worktree, the panel shows what git said.

## For your agent

The same actions are tools of the Feega MCP server, and of the agents inside Feega, with the same refusals. A refused write returns `outcome: dirty` and the reason.

| Tool | What it does |
|---|---|
| `feega_git status` | Branch or detached hash, number of changed files, clean or not |
| `feega_git branches` | Local branches, recent first |
| `feega_git switch` | Switch to a local branch |
| `feega_git branch_create` | Create a branch from HEAD and switch to it |
| `feega_git worktrees` | Worktrees with their branch |
| `feega_git worktree_open` | Open another worktree in Feega |
| `feega_git commits` | The last 20 commits |
| `feega_git checkout_commit` | Check out a commit (detached HEAD) |

They need Feega open in the project.
