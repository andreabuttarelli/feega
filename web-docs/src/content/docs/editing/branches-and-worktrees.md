---
title: Branches and worktrees
description: Switch branch, worktree or commit, carry changes to a new branch and open a pull request from the top bar, with the same actions for your agent.
sidebar:
  order: 14
---

The top bar shows the current branch next to the page checks. When HEAD is detached it shows the short commit hash instead. An orange dot means uncommitted changes. The control is hidden when the folder is not a git repository.

It runs the `git` already installed on your machine. No AI is involved.

## The popover

- **Branches**: local branches, most recently committed first. Type to filter. Click one to switch. Type a name that does not exist to see **Create `name` from `branch`**, which creates it from the current HEAD and switches to it. **New branch from `branch`** asks for a name and does the same, keeping your uncommitted changes in the working tree.
- **Pull request**: see [Pull requests](#pull-requests).
- **Worktrees**: every worktree of the repository, with its branch. Click another one to open it in Feega. Where the host cannot switch folders, the rows are disabled: run `npx feega` in that folder instead.
- **Recent commits**: the last 20 commits of the current branch, with message, author and time. Click one to check it out. This leaves a detached HEAD: Feega says so, and new commits belong to no branch until you create one.

After a switch the preview reloads and the Changes tab refreshes.

## Carry changes to a new branch

**New branch from `branch`** runs `git switch -c`: the new branch starts at the current HEAD and your uncommitted changes stay in the working tree, now on the new branch. The branch you left is exactly as it was. Nothing is stashed or discarded.

The name is checked with `git check-ref-format`. An invalid name, or one that already exists, is refused with the reason.

When a switch is refused because of uncommitted changes, the box offers a third button next to **Commit first** and **Cancel**: **Move changes to a new branch**. It asks for a name, prefilled with a suggestion such as `changes/2026-12-13`, and does the same.

## Pull requests

**Create pull request** opens a form for the current branch. It checks, in this order:

1. You are not on the default branch of `origin`.
2. The branch has commits ahead of the base.
3. The branch is on `origin`. If not, the button reads **Push and create** and runs `git push -u origin <branch>`. Feega never forces a push.
4. No pull request is open for the branch. If one is, the row reads **Open PR #N** with its state and a checks summary, and opens it on GitHub.

Each refusal says why in the row. On a remote that is not GitHub the row is disabled with the reason.

The form has the base (the default branch of `origin`, which you can change), a title (the last commit subject), a description (the commit list) and a draft toggle. With uncommitted changes it warns that they are not in the pull request and offers **Commit first**.

Feega creates the pull request with the first of these that is available:

1. The `gh` CLI, when it is installed and signed in.
2. The GitHub connection of your team in Feega, when you are signed in and your role can use GitHub. It cannot see pull requests that already exist, so it relies on GitHub refusing a second one.
3. The GitHub compare page in your browser, with the title and description filled in.

The owner and repository come from the `origin` URL, SSH or HTTPS. After creation the panel shows the link and an **Open** button.

## What is refused

| Action | With uncommitted changes |
|---|---|
| Switch branch | Refused |
| Check out a commit | Refused |
| Create a branch | Allowed: your changes come along untouched |
| Move changes to a new branch | Allowed: that is its purpose |
| Open a worktree | Allowed: it does not touch this tree |
| Create a pull request | Allowed, with a warning: uncommitted changes are not included |
| Push | Allowed. Never forced |

A refusal names the number of changes and offers **Commit first**, which opens the Changes tab with the commit area open, or **Cancel**. Untracked files count as changes.

Feega never stashes, resets, discards or force-checks-out, and this panel never deletes a branch or a worktree. When git itself refuses, for example a branch already checked out in another worktree, the panel shows what git said.

## For your agent

The same actions are tools of the Feega MCP server, and of the agents inside Feega, with the same refusals. A refused write returns `outcome: dirty` and the reason.

| Tool | What it does |
|---|---|
| `feega_git_status` | Branch or detached hash, number of changed files, clean or not |
| `feega_git_branches` | Local branches, recent first |
| `feega_git_switch` | Switch to a local branch |
| `feega_git_branch_create` | Create a branch from HEAD and switch to it |
| `feega_git_branch_from_current` | Move the uncommitted changes to a new branch, leaving the original as it was |
| `feega_git_pr` | Whether a pull request can be opened and why not, the suggested title and body, or the open one with its checks |
| `feega_git_create_pr` | Open a pull request for the current branch and return its link, or the reason it was refused. `push: true` pushes first |
| `feega_git_worktrees` | Worktrees with their branch |
| `feega_git_worktree_open` | Open another worktree in Feega |
| `feega_git_commits` | The last 20 commits |
| `feega_git_checkout_commit` | Check out a commit (detached HEAD) |

They need Feega open in the project.
