---
title: Migrate from Figma Sites
description: Copy a Figma Sites site into an Astro project on your machine, check it against the original, and edit it in Feega.
sidebar:
  order: 8
---

Figma Sites has no code export and its beta ends on 1 February 2027. Feega copies the live site into an Astro project: the real HTML, CSS and scripts, with every page, font, image and video downloaded. The copy runs without figma.site.

## Import

In a terminal:

```bash
npx feega import https://name.figma.site [folder]
```

The folder defaults to the site name. It must be empty or not exist yet.

In VS Code run **Feega: Import from Figma Sites**. It asks for the address and for the folder to create the project in, then opens the result in Feega.

On the Home of the desktop app, the browser Home and the VS Code dashboard, click the **Figma Sites user?** chip above Open folder and New project. Enter the address, check the folder it saves to, and click **Import**. Each page shows as it is copied, with a bar for the whole import. When it ends, the page shows how close the copy is to the original and an **Open project** button. If the copy does not match, it shows why and keeps the files, and **Try again** takes you back to the form.

The first run installs Playwright and Chromium for itself in `~/.feega/import-runtime`, or uses the Playwright already in your project. Add `--skip-check` to copy without building and comparing.

## What it does

1. **Finds the pages.** Links, `sitemap.xml`, menus opened at phone width and route names in the site's scripts. The report lists what was found, what was migrated and what could not be reached, with the reason.
2. **Downloads everything.** Assets go under `public/` and every address is rewritten to a local one. It waits between page loads to go easy on the server.
3. **Writes the project.** One Astro page per route, with `package.json` scripts `dev` and `build`.
4. **Checks the copy.** It builds the project, then for each page at 1440 and 390 pixels wide it:
   - loads the built site and scrolls it, and fails on any missing local file. A file the page still loads from another host after it renders is listed as a warning, one line per host, since the copy breaks if that host stops serving it;
   - compares a screenshot with the original (SSIM, at least 0.95; below it the check fails) and saves both side by side in `.feega-import/compare/`.

The summary is printed in the terminal, or shown in the **Feega import** output in VS Code. If a check fails, the command exits with an error and the project stays on disk, so you can look at the side-by-side images.

## Edit

Open the folder with `npx feega`. Click a text and change it: the edit is written to the page in `src/pages/`.

Figma's script draws the page again on load, and again when the width crosses a breakpoint, from the site's own data. That would put the old text back and drop the link to the source line. The project ships `public/_feega/keep-text.js`: each time the script draws a breakpoint, it puts back the text and the source link of that copy of the page. Edit at phone width and the phone copy changes, at desktop width the desktop copy. Text the script changes after it has drawn is left alone, so its animations keep working.

## Limits

- Only pages reachable from links, the sitemap, menus or scripts are copied. Pages behind a login or a form are not.
- Content loaded from a CMS at view time is copied as it was when you imported.
- Edits other than text, such as style changes on elements drawn by Figma's script, can be put back by the script on load.
- The old text can show for a moment before yours is applied.
- A check can pass while an animation differs. Look at the side-by-side images and the page itself.
