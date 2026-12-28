---
title: Diagrams in Markdown
description: A mermaid block in a chat message, a board doc or a Markdown file is drawn as a diagram, and a click on a node opens the file it names.
sidebar:
  order: 60
---

When an agent explains a new flow, a data model or several files that connect, it can draw it. A fenced block marked `mermaid` is drawn as a diagram wherever Feega shows Markdown: the chat, a doc on a board and a Markdown file opened as a tab. The text is the same Mermaid text GitHub draws, so the same block reads well there too.

````
```mermaid
flowchart LR
  A["Pricing page"] --> B["Start trial<br/>src/trial.ts"]
  class A exists
  class B change
```
````

## States

Give a node a class to say where it stands. Each state has a colour and a second sign, so none of them relies on colour alone, and a key under the diagram lists the states it uses.

| Class | Meaning | Look |
|---|---|---|
| `exists` | Already in the project | Blue, solid line |
| `todo` | To build | Orange, dashed line |
| `change` | To change | Orange, thick line |
| `missing` | Not connected | Grey, dotted line |

In a flowchart write `class A,B todo`. Other diagram types are drawn in the same colours without states.

## Actions

Under each diagram, left to right: enlarge, copy the text, copy the picture, add to a board. Enlarge opens it full size, with the wheel or the plus and minus buttons to zoom and a drag to move. Add to a board puts the text on the board as a doc, so it stays editable as Markdown.

## Click a node

A node whose label names a file of the project, for example `src/trial.ts` or `src/trial.ts:12`, opens that file when you click it. `board:<id>` opens a board. Feega checks that the file or board exists before it makes the node clickable: a name that matches nothing does nothing.

## Safety

A diagram only draws. Its text cannot run code, load a picture or a page from the web, or take you out of Feega: scripts, event handlers, links, remote images and styles that reach out are removed from the drawing. A diagram larger than 20,000 characters, or that takes more than 8 seconds to draw, is shown as text.

## When the text is wrong

Feega shows the text and the error in one line, and passes the error to the agent with your next message, so it can correct the diagram.

## The page of a Markdown file

The local editor also serves one small page that shows a project Markdown file with its diagrams: `/?doc=docs/plan.md`, and `&block=1` for the second diagram only. The path is relative to the project, never outside it. It updates when the file changes and works from a phone width of 360 px. A click on a node sends `{"kind":"feega-diagram-node","target":{...}}` to the app that hosts the page.
