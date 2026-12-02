---
title: Troubleshooting
description: Fixes for the common problems.
sidebar:
  order: 3
---

## The dev server is not found or does not start

Set [`feegaInspect.devCommand`](/more/settings/) to the command you use, such as `npm run dev`. With several apps in one folder, pass the app folder: `npx feega ./apps/web`.

## No app found here

Run Feega in your app's folder, the one with `package.json` and a dev script. When the folder holds apps in subfolders (up to two levels deep), Feega lists them and asks which one to open: a prompt in `npx feega`, a picker in the editor.

## No dev script in package.json

Feega lists the scripts of `package.json` and asks which one starts your app. Your choice is saved as [`feegaInspect.devCommand`](/more/settings/) in `.feega/settings.json`, so it asks once.

## Dependencies are not installed

When `node_modules` is missing, or the dev server stops on "Cannot find module", Feega asks before installing. In `npx feega` answer `Y` (the default) or `n`; in the editor click **Install dependencies**. It uses the package manager of your lockfile (npm, pnpm, yarn or bun), shows the install output, then starts the dev server again. Nothing is installed without your answer.

## The port is taken

`npx feega --port 5180` sets the editor port. The dev server port comes from your own config.

## The page reloads on every edit

Feega keeps its layout and history outside your project, so they do not trigger reloads. If an older version left a `.feega/` folder in your app, add it to your ignore file, so Tailwind and the dev server stop scanning it.

## Layers is empty

It fills in after the first update from the app. Interact with the page or make an edit.

## An edit is refused

Feega refuses what it cannot write safely: text from data, class names built by an expression. The message points at the source line.

## Clicking selects nothing on Next.js

Update the extension, or run `npx feega@latest`.

## Still stuck

Open an issue: [github.com/andreabuttarelli/feega/issues](https://github.com/andreabuttarelli/feega/issues).
