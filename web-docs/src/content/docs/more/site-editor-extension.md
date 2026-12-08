---
title: Site editor extension
description: Edit the text of your live site in Chrome and send the change to GitHub. In development, not in the Chrome Web Store yet.
sidebar:
  order: 8
---

The Feega site editor is a Chrome extension for a site that is already live. Open the site, click the extension, edit a text on the page, check it, and send it. Feega commits the change to the site's GitHub repository, and your host redeploys the way it always does. Nothing is built or run for you, and the production build of the site does not change. It is in development and not in the Chrome Web Store yet: you load it unpacked.

## Try it

1. Build the extension with `node site-extension/build.mjs` in the Feega repository, then open `chrome://extensions`, turn on Developer mode and choose **Load unpacked** on the `site-extension/dist` folder.
2. Open your live site and click the extension. Click **Sign in** and sign in with your Feega account in the window that opens.
3. Enter the repository (`owner/name`) and the branch, then click **Edit this page**. Feega remembers this pairing of the site and the repository for your account.
4. Click an outlined text, type, and press Enter. The page updates as you type.
5. The bar at the bottom shows `N changes`. **Send** commits them in one commit. **Discard** puts the texts back.

The extension reads the page you click it on, and only that page: it uses the permission Chrome gives an extension for the tab you invoke it on, so it works on any site without asking for access to all of them.

## What can be edited

Feega reads the text files of the repository (components, HTML, Markdown and MDX with their front matter, JSON and YAML data files such as translations) and matches each text on the page to its literal in the code. Text inside Markdown formatting such as bold or links is matched span by span, and the formatting stays. Text next to a template expression, like `Ship {count} items`, is matched on the plain parts.

- **Solid orange outline:** the text appears once in the code. Click it and type.
- **Dotted orange outline:** the same text appears in several places, for example a menu item in the header and the footer. Editing it changes every place and the page shows the change in all of them. The bar says `Editing all N places`.
- **Grey outline:** locked. Hover it to see why, usually that the text is not plain text in the code, for example it comes from a database.

Feega never guesses. Before it commits, it reads the branch again. If a text changed in the repository since the site was deployed, or now appears in a different number of places, nothing is written. Special characters are escaped for each file type, so typing `<` or a quote does not break the file, and when one of the places cannot hold the new text the whole change is refused.

If the page re-renders and resets a text, as React or Preact pages do, the extension puts your edit back.

## Sign-in and access

The extension never holds a GitHub token. It signs in to `oh.feega.app` with your Feega account, and the server commits with the GitHub account you connected in Feega. You need write access to the repository, and the site must be paired with that repository and branch, or the server refuses. Signing in lasts about an hour: after that, sign in again from the popup. **Sign out** forgets the account.

## Try it without GitHub

For a local check, set **Server** in the popup to a local target: `node site-extension/dist-tools/local-target.mjs --repo=<path to a clone> --port=<free port>`. It signs you in as a test user, remembers pairings in memory, and commits into that clone and, with `--push`, to its `origin`.
