---
title: Views side by side
description: See several views at once, move the chat to the other side and add your own buttons to the top bar.
sidebar:
  order: 12
---

In the chat layout every view opens in a tab. Put two or more together and they become one tab, a group. The icon of the group draws how its views are arranged.

## Tabs of every open project

In the desktop app the tab bar shows the tabs of every open project, grouped by project. Each group starts with the project's favicon and sits in its own pill; the project in view is bright, the others are dimmer. The favicon stays with one project open too.

Click a tab of another project and that project comes forward with that tab active, its canvas, layers, properties and branch. The sidebar and the chats on screen stay as they are, open groups and floating chats included; only the content changes. Opening a chat of another project is what changes the chats. Click a project's favicon to open its menu: the branch and worktrees, **publish**, and **Close project**. The branch name sits beside the favicon only when it is not the main branch, shortened in the middle; hover it for the full name. Close a tab of another project without leaving the one in view; closing the last tab of a group closes the group, not the project's running work.

Each group has its own plus button at its end. Its menu adds a page, board or flow. In a repository with several apps the menu starts with the apps; pick one to see its pages and open one as a tab of that app. The desktop top bar no longer shows the project and branch pill: `⇧⌘O` opens the menu of the project in view.

Groups follow the order projects were opened, and tabs keep their project's order. Drag a tab only inside its own group, and split views only inside one project. The bar scrolls sideways and keeps the active tab in view; other groups shrink to their favicon and a count when there is no room, never the active one. Cmd or Ctrl with 1 to 9, Ctrl+Tab and Ctrl+Shift+Tab, and Cmd or Ctrl+W move over all tabs in the order shown. Hover a tab to see its page and project.

## Put views together

Drag a tab onto an edge of the open view. A blue preview shows where it lands: left, right, above or below. You can also right click a tab and choose where to split, or press `⌥⌘\` to put the next tab beside the open one and `⇧⌥⌘\` to put it below.

Drag the space between two views to resize them. Double click it to give both the same size. With the keyboard, focus it and use the arrow keys, or Enter to even them out.

Click another tab to see that view alone. Click the group and its views come back as you left them. Every project remembers its own arrangement.

## Take them apart

Each view of a group has a slim header with its name. Drag it to the tab bar to give the view its own tab again, or open its menu and choose **move to its own tab**. **Close** closes only that view. To split up the whole group, right click its tab and choose **separate all**.

## Two pages at once

Two pages or boards can be live in one group. One click selects in either of them. There is always one selection: the properties, the shortcuts and the chat follow it. Undo goes back through your edits in order, wherever you made them. A third page or board waits until you choose **show it here**.

In VS Code and in Feega Cloud one page or board is live at a time. Every other view can stay beside it.

## Narrow windows

When the window has no room for the group you see one of its views at a time, with a small switch between them. The arrangement comes back when the window is wide again.

## Close every tab

Close the last tab, or every tab in a group, and no tab is left: the chat takes the whole window, and any chat opened beside it shares the space. The tab bar stays, with the plus and the recently closed tabs. Open a page, a board or a link and its tab comes back, with the chat back on its side and width. A project remembers that you closed every tab.

## Move the chat

Drag the chat by its header to the other side of the window. The width of the chat is kept.

## Your own buttons in the top bar

Ask Feego for a button or a menu at the right of the tab bar, for example "add a button that opens the pricing page on the phone". A button can open pages, boards, views and flows, arrange the views, put a sentence in the chat, open an `https` link, or run undo, redo, comments, full screen or reload. It acts only when you click it.

Right click a button to move it, remove it or undo the last change. When the bar is short of room, your buttons go in one menu. Share, publish and full screen always stay.

## Pictures in the chat

When Feego changes a page, a board or one frame, it can show it in the chat without opening it. Each card is a still picture with a readable name, such as "Home, phone" or "posters, launch". Hover it for Open, which goes to the page, board or frame. Click the picture to enlarge it. Several cards in one answer sit side by side. A card of an old answer keeps the picture of that moment and says "changed since" when the project moved on. The cards of the last answer redraw by themselves, one at a time.

Add one yourself: "Add to chat" in the page menu or the board bar, or the plus of the message box, then "Page, board or frame". It shows above the field with its picture and Feego receives the real reference with it.

The agent asks for a picture with `feega_show` and the `present` step. Pictures are kept in the Feega state folder of your user, not in the project, and the oldest are removed after 60.

## From the agent

Feego arranges the views with `feega_show`: `place` joins, `separate` takes apart, `focus` brings a tab or a group forward and `chat` moves the chat and `present` draws a still of a page, board or frame in the chat. It changes the buttons with `feega_top_bar`. While you are busy it offers the move, says which agent is asking, and waits for your click.
