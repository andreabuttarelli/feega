---
title: Workspaces
description: Open a monorepo with several apps, or sibling repos in one folder, and switch between the projects in one editor.
sidebar:
  order: 23
---

A workspace is a folder that holds more than one app. Feega opens it as one editor with a project switcher above Pages.

## Two layouts

- **Monorepo.** One repo, several apps: `apps/web`, `apps/docs`.
- **Sibling repos.** A parent folder with one repo per app: `app.example` and `landing` side by side. Open the parent folder.

Feega finds the apps by itself. No setup is needed.

## Switch project

The switcher sits at the top of the Pages tab and names the current project. Pick another one and Pages, Layers, Properties and the canvas show that project.

In the chat layout, open the plus at the end of a project's tab group and pick another app from the top of the menu; its pages follow in the same menu. The project's favicon holds its branch, worktrees, publish and **Close project**. **chats** sits in the top bar. The sidebar lists chats from every open and recent project; the panel icon or `⌘B` opens it, and the choice is remembered.

- A slow page list from the project you left never shows in the one you picked. Astro Starlight projects list their documentation pages.
- Only the project you are on starts. Another project starts the first time you open it.
- A project you leave keeps running, so coming back is instant. Everything stops when you close the session.
- Feega opens the project it remembers, or the first one on a new folder.

- Each project remembers the page you had open. Changes lists the edits of the project you are on, and its branch.

## Chats open together

When two or more chats of a project are open on the scene, the sidebar shows them as one row where the most recent one would sit. The faces share one avatar, up to three, with a count like `+1` for the others; the project favicon sits on the corner. The title joins their names and the tip lists them all, with the project below and the time of the most recent chat. A waiting chat shows its dot ahead of a running one.

Click the row to bring the scene back and focus the leading chat, or use the chevron to list the chats below: each can be focused, renamed or taken off the scene. The right arrow opens the list, the left arrow closes it. While searching, each matching chat shows as its own row, and the closed sidebar draws the same cell in its tile. Drag the right edge of the sidebar to resize it; double-click the edge to reset it. With the edge focused, the arrow keys resize it too, and the width is remembered across projects.

## Filter chats and tabs by project

The filter icon in the sidebar header narrows the whole window: chats and faces in the sidebar, and the project tab groups in the bar. Projects outside the selection keep running, only out of sight. The tooltip and label name **all projects**, the project's name, **3 projects**, or the name of a saved selection, and the icon reads as active while a filter is on.

Pick a project to see only it, or click its check (or `⌘`/`Ctrl`-click the row) to add and remove projects without closing the menu. **archived** combines with the selection. With more than one project picked, **save as…** keeps the selection by project folder; saved selections can be renamed or deleted, and a folder that is gone is skipped. The choice is remembered across restarts.

The project in front is always visible. If the selection leaves it out, Feega brings forward the first open selected project, or opens the most recent one. A project brought forward by a link, a notification, **open project** or a chat on the phone joins the selection. Closing a project removes it from the selection, and an empty selection returns to all projects.

The search icon opens a field in the same header row; **Esc** or an empty blur closes it and clears the query. Search looks inside the selection and says **N in other projects** when matches wait elsewhere; one click shows them. A dot on the filter icon says how many chats wait in other projects. A new chat still starts in the project in front, and the place chip lists the selected projects first, with the others under **other projects**. An agent asking to look into other projects sees only the selection while one is active.

## Undo and redo across projects

Undo and redo share one history across pages and projects, newest first. When the edit to undo is on another page or in another project, Feega goes there first: it switches project, opens the page and scrolls to the element. Then it undoes the edit, outlines the element and says what it did, for example `Undid: padding on Hero · /pricing (landing)`. If the page or project cannot load, the edit is still undone and the note still shows. Redo goes back the same way.

## Choose the projects yourself

Add `.feega/workspace.json` to the folder to rename, reorder or leave out projects:

```json
{
  "projects": [
    { "name": "Landing", "path": "landing" },
    { "name": "App", "path": "app.example" }
  ]
}
```

A path that is not a runnable app is ignored. A folder with a single project is not a workspace and looks as before.

## Flows across projects

A flow can start on one project and end on another. Tell Feega which production host each project stands for:

```json
{
  "hosts": {
    "www.example.com": "landing",
    "app.example.com": "app.example"
  }
}
```

A step on a listed host is played in the project it stands for, with real clicks and real pictures, and the cards of both projects sit in the same flow with arrows across. That project starts the first time a flow needs it. A host that is not listed is pictured through your browser, as before.

## Agents in a workspace

An agent started in the editor knows it is in a workspace. Its first message lists every project with its name, folder, framework and dev server address, marks the one you are on, and gives the hosts map. Its skills and tool servers come from all the projects, and it can read the folders of the other projects.

- **Monorepo.** One repo, so the agent's folder already holds every project.
- **Sibling repos.** The agent works in the repo of the project you are on. When a change spans repos, such as an API in one and its page in another, the agent opens a worktree in the second repo with `feega_worktree` and edits there. Each worktree is its own run to review, with its own branch and pull request. A run that changes nothing in a repo is dropped.

Approving a run applies it to its own repo, even if you have moved to another project since.

## Your other projects

A chat can also look into the other projects you opened on this computer. Ask it to match a color or a component from one of them. Feega asks you the first time a chat looks into a project and remembers your answer for that chat. Changes there arrive as a run to review, with the name of the project on it.
