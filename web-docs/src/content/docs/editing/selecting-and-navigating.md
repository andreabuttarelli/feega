---
title: Selecting and navigating
description: Pick elements, walk the tree and switch between Edit and Move.
sidebar:
  order: 1
---

## The mode rail

A thin rail at the far left switches the editor's mode. Hover an icon for its name and shortcut. From the top: the Feega menu (settings and account), Design, Flows, CMS and SEO. The Feega menu shows the current branch and opens its switcher. Changes is the last tab of the right bar, with a badge for the number of edits and the branch selector on top. Your agents sit below the modes as avatars: click one to slide its chat out from the rail in any mode, pin it to dock it in place of the left bar, press Esc or click the page to close. A dot shows when an agent is working, finished or waiting for you. The **+** adds an agent.

| Mode | Left bar | Right bar |
|---|---|---|
| Design | Layers, Pages, Components, Tokens | Style |
| Flows (`G`) | Pages and problems | none |
| CMS | Collections | Preview |
| SEO | Page checks and Page SEO | Style |
| Changes | The edits, with revert, diff and commit | Style |

SEO and Changes show a count when there are checks to fix or edits to review.

In Design the left bar header has one segmented control, Layers, Pages, Components and Tokens, and a **+** button that opens the insert menu with elements, Library and plugin items.

## Edit and Move

- **Edit** (`D`): clicks select elements.
- **Move** (`N`): clicks use your app, so you can follow links and reach other pages and states.

## Selecting

- Click an element to select it. The selection maps to a file, line and column.
- The breadcrumb walks up to parents and across to siblings.
- Pick from the [Layers](/editing/layers/) tree.
- Keyboard: see [Shortcuts](#shortcuts).

## Ask the agent about the selection

With one or more elements selected, a slim bar appears just above them, centred on the selection (below it when there is no room above): "Ask the agent about this…". Type an instruction, for example "make these cards the same height", and press `Enter` or click the arrow button.

- A new agent chat starts. Its first message holds your text and the same selection context as Copy for agent: each element's file and line, its selector, its visible text (up to 120 characters), the page and the preview width.
- The field closes and you keep editing. A small "Agent working" chip shows while the chat runs. Click it to open the chat.
- `Shift+Enter` adds a new line. `Esc` closes the field. `⌘K` (`Ctrl+K`) focuses it.
- The field hides while you pan, zoom, drag or edit text inline.
- With no coding agent set up, `Enter` copies the prompt and the selection to the clipboard instead.

## Selecting several elements

- In Layers, `Shift+click` selects every visible row between the last clicked row and this one. `⌘+click` (`Ctrl+click` on Windows and Linux) adds or removes one row.
- In the preview, `Shift+click` or `⌘+click` adds or removes an element.
- Every selected element is outlined. The last one clicked is the primary: it shows the label, feeds the breadcrumb and the source badge.
- The Style tab shows "N elements selected" with Duplicate, Wrap, Unwrap, Delete and Copy for agent, then the properties the elements share. See [Editing several elements](/editing/properties/#editing-several-elements).
- Right-click on a selected element acts on the whole selection. Right-click on another element selects just that one first.

Delete, duplicate, wrap and unwrap apply to all selected elements as one change: one undo restores everything, across files.

- Wrap puts the selection in one container only when the elements are adjacent siblings of the same parent in one file. Otherwise nothing is written and the reason is shown.
- Elements that cannot be edited, such as items rendered by a loop without a resolvable array, are skipped. The rest are changed and the notice says how many and why.

## Shortcuts

Use `Ctrl` instead of `⌘` on Windows and Linux. Shortcuts are ignored while you type in a field or editable text.

| Action | Key |
|---|---|
| Delete | `Delete` or `⌫` |
| Duplicate | `⌘D` |
| Wrap in a container | `⌘G` |
| Unwrap | `⇧⌘G` |
| Select all siblings | `⌘A` |
| Copy for agent (all selected, one block) | `⌘C` |
| Ask the agent about the selection | `⌘K` |
| Select the parent, which also ends a multi-selection | `Esc` |
| Select the first child | `Enter` |
| Select the parent | `Shift+Enter` |
| Next sibling | `Tab` |
| Previous sibling | `Shift+Tab` |
| Switch between the page and Flows | `G` |

## Preview size

The device bar sets the preview to full, desktop, tablet or phone. The default is a setting: [`feegaInspect.defaultSize`](/more/settings/).

## Open in editor

From Changes, open the source at the line of the edit. In `npx feega` this uses `code -g`, else `$VISUAL` or `$EDITOR`, else prints the path.

## The bottom strip

A thin strip along the bottom of the preview holds the Edit and Move switch, undo and redo, and, on the right, the Motion and Logs icons. See [Logs and Motion](/editing/logs-and-motion/).

Notices over the preview, such as "Saved to", have a close button.
