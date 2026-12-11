---
title: Flows and review
description: See how your pages link together, comment on a page or element, send a comment to your agent and keep decisions as design rules.
sidebar:
  order: 27
---

## Flows

Open the Pages tab and choose Open flows, or click the grid button next to the address bar. Every page of the project is a card at desktop, tablet and phone width, and an arrow joins two pages when one links to the other.

Arrows come from a static scan of each page file and its script next to it: `href`, `to`, `action` and `url` values, `goto(...)`, `push(...)`, `redirect(...)` and Markdown links that point to a path. A link to a dynamic page such as `/blog/hello` points to `/blog/[slug]`. Links that live only in a shared layout, such as the main navigation, are not drawn on every page. Click a card to open the page in the editor.

## Comments

Comments need a shared session. They anchor to an element or to a page.

- On an element: select it, then press `C` or click Comment. The comment keeps the file, line and selector of the element.
- On a page: in Flows, click Comment next to the page name. The comment is anchored to the top of the page file.

Visitors who can comment in a shared session can add and reply from the Comments tab. Only the person running Feega can resolve.

## Send to agent

Send to agent in the Comments tab gives your agent the comment, its replies, the file, line and column and the selector, in the Agent tab. Copy for agent copies the same text.

## Save as design rule

When you resolve a comment, tick Save as design rule. Feega appends one line to `DESIGN.md` at the project root, creating the file if it is missing: the comment text and its file and line. The Add DESIGN.md check then passes.
