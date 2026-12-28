---
title: Undo and changes
description: Review every edit as a diff, undo it, redo it, or revert it.
sidebar:
  order: 9
---

Each edit is a step. Undo and redo walk the steps. The **Changes** tab lists every edit with its file and line.

**Copy for agent** at the bottom of Changes copies one prompt: every edit and every open comment, grouped by file and then by line. Each line has the file and line, the kind of change (style, text, dom or comment), the value before and after, the element and the page. Paste it into any agent.

For each change you can select it in the page, open the source, show the diff, or **Revert** it. When later edits sit on the one you revert, a dialog lists them (the first five, then "+N more"). **Revert this and the later edits** reverts them newest first as one step, and one redo brings them all back. **Cancel**, or Esc, changes nothing.

## Before and after

In the **changes** tab of the chat layout, **before and after** shows the whole page as it was and as it is now. The button at the top compares with the start of the listed changes, the one on a checkpoint compares with that checkpoint. Click a change to see the element alone, then **see the whole page before and after** for the page.

- **side by side** shows both pages. **slider** puts one over the other: drag the handle, or use the arrow keys, Home and End. Feega remembers the one you chose.
- **desktop**, **tablet** and **phone** change the width of both pages. Scrolling one scrolls the other.
- **hold to see before** shows only the old page while you hold it, in the slider.
- **keep** closes the view and changes nothing. **go back to before** and **undo this** do the same as the buttons in the list. Esc closes the view.

When a side cannot start or load, its half says why. When two versions of a page look the same, the view says so.

To compare two worktrees this way, open Compare and choose **Slider**. On a [prototype board](/editing/boards/#prototype-directions), **Before and after** compares a direction with the live page, and **Compare with…** compares any two finished directions (pages or graphic frames).

## Visual diff

**Visual** on a change shows the element before and after the edit, at the same scale, side by side or stacked when the element is wide. For a text edit, removed words are struck through in red and added words are green. Feega takes the pictures when you select the element and again once the page has reloaded and the element is found. If a picture could not be taken, the row says "No preview". The last 50 changes keep their pictures in `.feega/visual/`, which git ignores.

## Ask the agent to review

**Ask agent to review** sends the change's diff, summary, blast radius and both pictures to the agent chat that is open. The agent answers whether the edit breaks anything, whether it is the idiomatic way (a token or class rather than an inline value) and whether it has side effects. The row shows **✓ Looks good**, or **⚠** with a one-line reason. When the agent has a fix, **Apply suggestion** drafts it in the agent chat. Open an agent chat first, or the row says so.

In the chat layout, these rows are in the **changes** tab, under the checkpoints.

**Revert all** returns the files to how they were before your edits.

History is kept between sessions. Edits you make by hand in the same files are respected: undo does not overwrite them.

The editor layout and the history are stored outside your project, so they never trigger reloads of your dev server and never show up in your commits. With `npx feega`, settings live in `.feega/settings.json` in the app folder.
