# 0013 One shell, many projects

## Status

Proposed, 2027-01-02. Issue #5074.

## Problem

Each open project is a whole editor: sidebar, tab bar, chat and page. Changing project swaps all of
it, so the chat and the sidebar change with the page.

## Decision

The window keeps one shell: sidebar, tab bar and chat. Only the work area changes. The page of
another project is the editor of that project in pane mode (`?pane=<tab>`), in an iframe of the
shell. Pane mode already hides the sidebar, the tab bar and the chat. Electron and Tauri use the
same code.

A pane stays alive when hidden, so going back is instant.

## What changes

1. **Messages.** A pane talks to one exact origin, given by the shell, never `*`. The shell
   accepts only the frame it made, at the origin it gave. The pane accepts only its parent.
2. **Clipping.** A pane on another origin cannot reach `window.frameElement`. It says the area it
   needs and the shell clips the frame.
3. **Framing.** The editor allows `'self'` plus the exact origins of the editors this app opened.
   No wildcard port: another local server must not frame an editor, which can write files.
   `X-Frame-Options` cannot list origins, so it is dropped only when that list is not empty. An
   editor opened alone keeps the headers of today.
4. **Tabs.** The pane's project owns its tabs and layout. The shell shows them and sends the choice.
5. **Chat.** A request from a pane carries its project, and the shell's chat runs it there.
6. **Desktop bridge.** A pane has none. What needs it is asked of the shell.

## Rejected

- **Keeping the chat in its own native view.** Menus and dialogs could not cross the view's edge,
  and Electron and Tauri would each need their own layout.
- **Copying the chat state between editors.** Scroll, drafts and focus would still jump.

## Order

Each step ships off until the last one works in both apps.

1. Framing rule and exact origins, with tests that refuse a foreign origin.
2. Messages and clipping across origins.
3. Tabs of the other project in the shell.
4. Chat requests with their project.
5. The switch in Electron, then in Tauri.
