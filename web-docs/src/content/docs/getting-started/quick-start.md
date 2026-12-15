---
title: Quick start
description: Your first edit with Feega, from opening the app to the diff in your source.
sidebar:
  order: 3
---

1. Open your project folder in your editor.
2. Open the command palette and run **Feega: Open from current workspace**. Or right-click a folder or a page file in the Explorer and choose **Design this folder with Feega** or **Design this page with Feega**. Or run `npx feega` in the app folder. To pick or create a project from the Feega dashboard instead, run **Feega: Open dashboard**.
3. Feega starts your dev server and opens the app beside your code. The first time, a full-screen **Sign in** comes first (optional: **Skip** or Esc moves on). Then Designer, the first agent of your team, greets you in a centered chat while Feega checks your pages in the background. It compliments something real it found in your project, lists the top issues, and introduces Developer, SEO & GEO and Growth. **Suggest fixes** starts the fixes, and the chat flies into Designer in the left rail. Nothing changes until you approve, and no model is called to write that conversation. If no coding agent is installed, Designer asks you to install one. It shows in the editor tab (the extension, the desktop app, and the browser tab `npx feega` opens), never in the terminal, and only once per user. To see it again, choose **Show onboarding** in the Feega menu, or run `npx feega --onboarding`.
4. In **Design** mode, click an element. The right bar switches to Style and shows its properties.
5. Change something: a colour, a padding, a font size. Double-click text to edit it in place.
6. Open **Changes** to see the edit as a diff in your source. Undo it, or keep it.
7. Something off? **Help** in the Feega menu has **Send feedback** (opens the Discord) and **Report a problem** (opens a GitHub issue with your Feega version, framework and styling filled in).

Check that your framework is in [Supported frameworks](/frameworks/supported-frameworks/). Astro and Nuxt need Feega to start the dev server.

Use **Navigate** mode (key `N`) to click through your app. Switch back to **Design** (key `D`) to edit.

Pick the preview width with the device bar: full, desktop, tablet or phone. At a smaller width in a Tailwind project, the edit goes to the class that applies at that width.

Next: [selecting and navigating](/editing/selecting-and-navigating/).
