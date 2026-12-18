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

- Only the project you are on starts. Another project starts the first time you open it.
- A project you leave keeps running, so coming back is instant. Everything stops when you close the session.
- Feega opens the project it remembers, or the first one on a new folder.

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
