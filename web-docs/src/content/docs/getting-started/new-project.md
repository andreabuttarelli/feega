---
title: Start a new project
description: Create a project from the desktop app with a framework and a template.
sidebar:
  order: 6
---

The [desktop app](/getting-started/desktop/) can create a project for you. Open it and press **New project**, or the plus in the tab bar and then **New project**.

## Options

| Option | Choices |
|---|---|
| Framework | React (Vite), Next.js, SvelteKit, Vue (Vite), Astro, Nuxt |
| Template | Blank, Landing, Portfolio, Dashboard |
| Name | Becomes the folder and package name |
| Folder | Where the project folder is created. Defaults to Documents |

Templates are built from free [library](/getting-started/library/) sections. The folder must be new or empty.

## What happens

1. Feega writes the project files.
2. For React (Vite), Next.js, SvelteKit and Vue (Vite) it adds the Feega source-map plugin. Astro and Nuxt need no plugin, Feega starts their dev server.
3. `npm install` runs. Progress shows in the tab.
4. The project opens as a tab with its dev server and the editor.

Installing needs the network and Node.js. If Node.js is missing or too old, the app says so and links to nodejs.org.

## In the chat layout

The home screen has **new product**, where you tell the idea and your agent designs it, and **start from a template**, which needs no agent: pick the template, framework, name and folder, then **create**. While either one works you can **cancel**: nothing is left on disk, and a folder that was there before is kept.

## Clone a repository

In the chat layout, choose **clone a repository** on the home screen; **+** in the rail leads there, or lists **Clone a repository** in its menu. Paste a git address (`https`, `ssh`, `git@host:owner/repo`) or pick one of your cloud projects, choose the folder, then **clone**. Git's progress is shown and you can cancel it. It uses your own git credentials and never asks for a password, so set up access first for a private repository. If the folder already exists, it is opened as it is.

## Account

An account is optional. After your first project the app offers once to create a free account, with **Sign in** and **Later**. Later is remembered.
