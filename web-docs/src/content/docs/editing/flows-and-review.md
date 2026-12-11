---
title: Flows and review
description: See how your pages link together, comment on a page or element, send a comment to your agent and keep decisions as design rules.
sidebar:
  order: 27
---

## Flows

Open the Pages tab and choose Open flows, or click the grid button next to the address bar. Every page of the project is one desktop card, and an arrow joins two pages when one links to the other.

Pages sit in columns by how far they are from the home page: the home page first, then the pages it links to, then the pages those link to, so arrows run left to right. Pages nothing links to are in the last column. Hover a page name to show tablet and phone cards for that page. Click a card to open the page in the editor.

Arrows come from a static scan of each page file, the script next to it and the layouts above it: `href`, `to`, `action` and `url` values, `goto(...)`, `push(...)`, `redirect(...)` and Markdown links that point to a path. A link to a dynamic page such as `/blog/hello` points to `/blog/[slug]`. Navigation calls count only when the path is a literal string.

An arrow starts at a dot on the element that holds the link, found through its source file and line. Hover the dot to outline that element and the page the arrow points to. When the element cannot be found, for example a `goto(...)` call or an element below the part of the page shown, the arrow starts at the edge of the card.

A link that sits in a shared layout, such as the main navigation, is drawn once as a dashed nav arrow with the number of pages that carry it. Click its dot to draw it from every page, and click again to fold it.

## Comments

Comments need a shared session. They anchor to an element or to a page.

- On an element: select it, then press `C` or click Comment. The comment keeps the file, line and selector of the element.
- On a page: in Flows, hover the page and click Comment next to its name. The comment is anchored to the top of the page file. Error pages such as 404 have no Comment button.

Visitors who can comment in a shared session can add and reply from the Comments tab. Only the person running Feega can resolve.

## Send to agent

Send to agent in the Comments tab gives your agent the comment, its replies, the file, line and column and the selector, in the Agent tab. Copy for agent copies the same text.

## Save as design rule

When you resolve a comment, tick Save as design rule. Feega appends one line to `DESIGN.md` at the project root, creating the file if it is missing: the comment text and its file and line. The Add DESIGN.md check then passes.
