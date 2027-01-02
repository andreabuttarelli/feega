---
title: Parallel agents in worktrees
description: Run several agents at once, each in its own git worktree with its own live preview, then compare the pages side by side and merge or discard.
sidebar:
  order: 15
---

Each agent task gets its own git worktree and branch, so agents never touch each other's files or yours. The worktrees panel lists them, and you review an agent's work by looking at the running app, not only the code.

Open the panel with the branch icon at the bottom of the rail, or the branch pill at the top left. It needs a git repository.

## The list

- Every worktree of the project with its branch, and local branches that have no worktree yet.
- The chats of each worktree, matched by the folder the agent ran in.
- A green dot where an agent is working. A **review** badge where an agent run waits for you.
- An **interrupted** badge where the host restarted while an agent was working. The run is never started again on its own: discard it and ask again.
- A pull request icon on branches with an open pull request. This needs the GitHub CLI (`gh`) signed in. Without it the icon is skipped.
- **Closed**: branches already merged into the base, and worktrees whose folder was removed.

Click a worktree to point the editor at it: the canvas and the source follow, and the same route stays open when it exists there. Each worktree starts its own dev server, on its own port, the first time you view it.

## Watch an agent work

Open a worktree whose agent is running and the canvas shows its app, live. Each running worktree keeps its dev server warm, so switching back and forth does not restart anything.

- A strip at the top of the canvas shows the agent's latest step and the file it is editing. It fades 20 seconds after the last step.
- Edits land in the preview through hot reload as the agent saves them, and the changed element gets a brief outline on the canvas card.
- **Follow** in the strip moves the canvas to the page the agent is editing.
- The branch pill at the top left opens a quick switcher: every worktree with a live dot for working agents, the last step, and a small live preview. Press `Alt+[` or `Alt+]` to cycle through the worktrees, and `Alt+C` to compare.

## When an agent finishes in its own copy

A bar above the message box says **Finished in its own copy**. **See it** opens that version. **Bring into** followed by the branch name puts the work into the branch the agent started from. Close the bar to dismiss it for that run; its proposal stays in Overview. The page preview in the reply appears once the work is in your branch.

## New agent task

Press **+**, type what the agent should do and press **Start agent**. Feega creates a worktree on a new branch from the current commit, under `.feega-worktrees/` next to the project, and starts the agent there with your prompt. The agent follows the same permission rules and ask-first questions as any other chat.

## Compare

There are four ways in. Compare shows the branch you are on and another one side by side, with the branch named on each side. Both previews start on demand, and an already running preview is reused.

- The compare icon on a row of the worktrees panel.
- The compare icon that appears when you hover a row in the branch switcher, or focus it with the keyboard.
- The compare icon in the bottom bar, next to the design tools. On a worktree it compares that worktree with main. On main with one other worktree it compares with that one. With several it opens a list, the most recently active first. It is hidden when the project has no worktrees, and in a narrow window it moves into the **More** menu. Click it again to close Compare.
- **Alt+C**, which opens and closes Compare the same way as the bottom bar icon.

When you are viewing a worktree, the live strip and the **Following** bar also offer **Compare with main**.

Compare opens on the page you are looking at, at the same scroll position. Closing it, with the close button, **Esc** or **Alt+C**, leaves the editor as it was: same mode, page, scroll and selection.

- Route and scroll are synced: navigate or scroll one side and the other follows. Edit the **Route** field to jump both.
- Click a branch name above a side to choose another version: any worktree, or any local branch. **Swap sides** exchanges them. A branch without a worktree opens in a temporary one, checked out next to the project and removed when you close Compare. Your branches and uncommitted work are never touched.
- **Pixel diff** screenshots both sides and marks the changed pixels in red over a faded copy of the worktree, with the share of pixels that changed.
- The side panel lists the files changed since the branch left the base, including edits the agent has not committed yet, and how many commits the branch is ahead and behind.

## Compare one component

Select a component instance and choose **Compare component** in the Properties bar or the context menu, or click the compare icon on a row in the Components panel. The bottom bar's compare menu also offers **Compare this component** while one is selected.

The component renders alone, in both versions, side by side, with the props it has now. **Props** and the variant list change them on both sides at once. **Pixel diff** works the same as for pages. The files list shows only the component's file and what it imports. If the component does not exist in a version, that side says so.

## Merge and discard

The buttons name the version they act on. **Merge** is offered when one side is main and the other is a worktree, and merges that worktree into main. **Discard** is offered for each worktree side, never for main, the worktree you are in, or a temporary one.

- **Merge into base** asks first. **Fast-forward** keeps history linear and is only offered while the base has not moved. **Merge commit** always works unless it conflicts, in which case Feega aborts the merge and leaves the base as it was.
- Merging is refused while the base or the worktree has uncommitted tracked changes.
- **Discard worktree** asks first, removes the worktree folder and deletes its branch. A branch with unmerged commits is kept until you confirm **Discard anyway**. The main worktree and the one you are in cannot be discarded.

Feega never stashes, resets or force-deletes without that explicit second confirmation.
