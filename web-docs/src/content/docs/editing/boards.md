---
title: Boards
description: Keep notes, images, links and docs next to your app on an infinite canvas. Every item is a file in your project, so agents and teammates edit them too.
sidebar:
  order: 28
---

A board is a free canvas for the material around your design work: a sentence you do not want to lose, a screenshot, a link, a short doc. Open Flows in the mode rail. The left bar lists your boards above their items.

There is no panel around the items. They sit on the canvas anywhere, in every direction, negative positions included. Opening a board, or choosing Zoom to fit in the bar above the canvas, fits all its items in view.

## Items

| Kind | What it is | Edit |
|---|---|---|
| Text | Plain text on the canvas, no card behind it | Double-click |
| Image | A png, jpg, webp, gif or svg up to 8 MB | Move and resize |
| Link | The title, the site and the picture of a page, fetched when you add it | Double-click to change the address, Cmd or Ctrl and double-click to open it |
| Doc | Markdown, shown as a document | Double-click to edit the markdown |
| Graphic frame | A poster or social post written in code, at a fixed size | Select it, double-click to select elements inside |

Add an item from the bar above the canvas, or paste or drop onto the canvas: an image becomes an image, a link becomes a link, a short text becomes text and a long text or markdown becomes a doc. New items land under the pointer, or in the centre of the view.

## Graphic frames

The frame button in the bar above the canvas adds a graphic frame: Link preview (1200×630), Post (1080×1350) or Story (1080×1920). A frame is a React component in a file of the board folder, rendered by your project's own dev server, so it can use your components, styles and fonts. Nothing is added to your production build.

Click a frame to select it. Double-click to go inside: click an element to select it, and the right bar shows its properties as for any page. Double-click a text to edit it. Changes are written to the frame's source (a colour lands in the CSS module next to it, as in your pages). Press `Esc` to go back to the frame.

With the frame selected, `1x` and `2x` next to it export a PNG into `exports/` in the board folder.

Frames need your app running: without a dev server the frame shows that, and nothing else on the board is affected. Frames are React for now.

## Select and move

Click an item to select it. Shift-click adds to the selection. Drag on empty space to select with a rectangle. Drag to move, drag a grip to resize. Hold Space, or use the middle mouse button, to pan with the pointer. Scroll pans and pinch or Cmd and scroll zooms, also when the pointer is over an item.

| Key | Does |
|---|---|
| `Backspace`, `Delete` | Delete the selection |
| `Cmd D` | Duplicate |
| `Cmd Z`, `Shift Cmd Z` | Undo, redo (files included) |
| `Cmd A` | Select all items |
| `Esc` | Clear the selection |

In the left bar the items are the layers of the board, topmost first. Click a row to select the item and bring it into view, drag a row to change the stacking order, hide or lock it with the icons on the row, right-click for Duplicate, Bring to front, Send to back and Delete. Hide and lock last for the session only.

## Boards

The plus next to Boards makes a new board. Double-click a board to rename it. The trash icon asks twice before it deletes the board and its files.

## Everything is a file

A board is a folder of files in the project:

```
.feega/boards/pricing/
  board.json        title and one line per item: id, kind, x, y, w, h, author, source
  text-k3j2ab.txt   the content of one text item
  doc-91hd0q.md     the content of one doc
  frame4hjall.tsx   the code of one graphic frame
  exports/          PNGs exported from frames
  link-ab12cd.json  url, title, site and picture of one link
  image-x82nq1.png  the image
```

Each item has its own content file, so two people or two agents editing different items never conflict. The layout is one line per item, so a merge stays readable. Commit `.feega/boards`: it is your team's board.

An agent or a teammate that edits these files changes the open board within a second.

## Agents

Agents work on boards through the `feega_boards` tool, with no editor needed for reading and writing:

- `list` and `read` return the boards with every item, its position, size, author and content.
- `create` makes a board. `add` puts a text, doc, link or image on it, at a position you choose or under the existing items. `update` changes content or position. `remove` deletes items and their files.
- `screenshot` opens a board, or one item, in the running editor and returns a picture of it.

Items an agent adds show its name as the author. In a chat, a link to a board or to one item opens that board, with the item selected.
