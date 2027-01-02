# 0013 One shell, many projects

## Status

Accepted, 2027-01-02. Issue #5074.

## Problem

Each open project is a whole editor: sidebar, tab bar, chat and page. Changing project swapped all
of it, so the chats and the sidebar changed with the page.

## Decision

The window has two seats. The **shell** is the project whose sidebar, tab bar and chats are on
screen. The **page** is the project whose content is in the box. When they differ, the editor of
the page project runs as a guest: it hides its own sidebar, bar and chats, and its native view is
placed on the box that the shell reports.

- A click on a tab changes only the page. The shell is not hidden, resized or reloaded.
- Opening a chat of another project makes that project the shell.
- The top bar acts on the project of the page.
- Open groups of the sidebar are saved with the app, so they are the same in every project.

`desktop/src/main/one-shell.ts` holds the seats. Electron and Tauri both use it. Each app only
places native views.

## Menus and dialogs of the shell

A native view covers what is under it. While the shell has a menu or dialog over the box, it goes
above the page with a see-through hole, and goes back under it when the menu closes.

A chat that floats over the box would keep the shell above and the page out of reach. So the page
takes the free space beside that chat, and the chat does not move.

## Rejected

- **The page in an iframe of the shell.** It needs new framing headers, clipping and message rules
  between origins, for an editor that can write files.
- **The chat in its own native view.** Menus and dialogs could not cross the edge of the view.
- **Copying the chat state between editors.** Scroll, drafts and focus would still jump.

## Limits

- Tauri on Windows and Linux keeps the full switch: its web views are not see-through there.
- If floating chats leave less than 300 px, the page covers them.
- The main chat docks when it floats and another project is in the box.
