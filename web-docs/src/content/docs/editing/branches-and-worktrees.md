---
title: Branches and worktrees
description: See and switch the branch, worktree or commit, stay in step with the remote, and see pull request conflicts, from the Changes tab, with the same actions for your agent.
sidebar:
  order: 14
---

The Feega menu (the logo at the top left) shows the current branch. Click it to open the Changes tab of the right bar, where the branch selector sits on top. When HEAD is detached it shows the short commit hash instead. An orange dot means uncommitted changes. The control is hidden when the folder is not a git repository.

In the chat layout, press **+** and pick **changes**: the branch selector and the commit area sit on top. The branch chip next to the project name opens the project menu: worktrees with a preview on top, then **Other branches**, most recent first. Type to find any local branch, and click one to look at it.

## Looking at another branch

You can change branch at any time, also with unsaved changes or while an agent works.

- When the project folder is clean and no agent works in it, Feega switches that folder.
- Otherwise the branch opens in its own folder next to the project, ready to edit. Your changes and the agent's work stay where they are.
- A branch that is already open somewhere opens from there, with its edits.

When you bring an agent's finished copy into the branch it started from, Feega writes it into the folder that has that branch open. If no folder has it, Feega opens a copy of that branch first.

An agent that is working stays in its folder. On your next message it hears which version you are looking at. Selections and questions about the page include the branch, short commit and whether the folder has unsaved changes, with the folder name. An agent working in another folder is told which version you were looking at. **Manage worktrees** removes the folders you no longer need.

When a second chat starts a turn while another agent is already changing files in the same folder, Feega gives the second chat its own copy and says so in the chat. It stays in that copy on later turns.

Two agents that start together share the folder until one of them changes a file. When the second one starts to write while the first is still working, Feega stops it, puts back the edit it had just made, and restarts its turn in its own copy. If the copy cannot be made, it goes on in the shared folder. Files changed by a shell command are not noticed as the start of writing, and a file the agent had already deleted or moved is not put back.

It runs the `git` already installed on your machine. No AI is involved.

## The popover

- **Branches**: local branches, most recently committed first. Type to filter. Click one to look at it. Type a name that does not exist to see **Create `name` from `branch`**, which creates it from the current HEAD and switches to it.
- **Worktrees**: every worktree of the repository, with its branch. Click another one to open it in Feega. Where the host cannot switch folders, the rows are disabled: run `npx feega` in that folder instead.
- **Recent commits**: the last 20 commits of the current branch, with message, author and time. Click one to check it out. This leaves a detached HEAD: Feega says so, and new commits belong to no branch until you create one.

After a switch the preview reloads and the Changes list refreshes.

## What is refused

| Action | With uncommitted changes |
|---|---|
| Switch branch | Allowed: the branch opens in its own folder and your changes stay here |
| Check out a commit | Refused |
| Create a branch | Allowed: your changes come along untouched |
| Open a worktree | Allowed: it does not touch this tree |

A refusal names the number of changes and offers **Commit first**, which opens the Changes list with the commit area open, or **Cancel**. Untracked files count as changes.

Feega never stashes, resets, discards or force-checks-out, and this panel never deletes a branch or a worktree. When git itself refuses, for example a branch already checked out in another worktree, the panel shows what git said.

## Staying in step with the remote

While the Changes tab is open, Feega runs a quiet `git fetch` about once a minute. When the remote branch gets ahead of yours, a notice under the branch says how many commits you are behind, with an **Update** button.

- Behind only: Update fast-forwards.
- Behind and ahead: Update rebases your commits on top, in one click, and does not push.
- On a conflict, or with uncommitted changes in the way: Feega aborts the rebase, leaves the repository exactly as it was, and offers **Ask (agent) to sync**, which hands the agent the branch state and git's error.

When the network or the remote is unreachable, the fetch waits longer each time, up to fifteen minutes, and goes back to once a minute when it works again. Feega never merges, forces, stashes or discards.

## Pull request conflicts

When the branch has an open pull request on GitHub and GitHub says it cannot merge, the Changes tab shows **Pull request #N conflicts with main** and lists the conflicting files. **Resolve with (agent)** starts it with the pull request, the base branch and the files. Feega reads the pull request through the GitHub connection of your Feega team (see [Team GitHub](/more/team-github/)), and finds the files with `git merge-tree`, which changes nothing in your working tree. Without a team GitHub connection, or when the remote is not on GitHub, nothing is shown.

## For your agent

The same actions are tools of the Feega MCP server, and of the agents inside Feega, with the same refusals, except that `feega_git switch` never opens another folder: it is refused with uncommitted changes. A refused write returns `outcome: dirty` and the reason.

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
| `feega_git sync` | Commits behind and ahead of the remote |
| `feega_git update` | Fast-forward or rebase onto the remote, aborting on a conflict; never pushes |
| `feega_git pr` | Conflicts of the branch pull request with its base: state and files |

They need Feega open in the project.
