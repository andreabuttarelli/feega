---
title: Site editor extension
description: Edit the text of your live site in Chrome and send the change to GitHub. In development, not in the Chrome Web Store yet.
sidebar:
  order: 8
---

The Feega site editor is a Chrome extension for a site that is already live. Open the site, click the extension, edit a text on the page, check it, and send it. Feega commits the change to the site's GitHub repository, and your host redeploys the way it always does. Nothing is built or run for you, and the production build of the site does not change. It is in development and not in the Chrome Web Store yet: you load it unpacked.

## Try it

1. Build the extension with `node site-extension/build.mjs` in the Feega repository, then open `chrome://extensions`, turn on Developer mode and choose **Load unpacked** on the `site-extension/dist` folder.
2. Open your live site and click the extension. Enter the repository (`owner/name`), the branch, the Feega server and a Feega API key, then click **Edit this page**.
3. Click an outlined text, type, and press Enter. The page updates as you type.
4. The bar at the bottom shows `N changes`. **Send** commits them in one commit. **Discard** puts the texts back.

## What can be edited

Feega reads the text files of the repository (components, HTML, Markdown and JSON, including translation files) and matches each text on the page to its literal in the code. A text is editable only when it matches exactly one place. Orange outlines are editable. Grey outlines are locked, and hovering one says why: the text is not plain text in the code, or the same text appears in several places.

Feega never guesses. Before it commits, it reads the branch again. If the text changed in the repository since the site was deployed, the change is refused and nothing is written. Special characters are escaped for the file type, so typing `<` or a quote does not break the file.

## Sign-in and access

The extension never holds a GitHub token. It sends your Feega API key to `oh.feega.app`, which commits with the GitHub account you connected in Feega. You need write access to the repository.

## Try it without GitHub

For a local check, point the Feega server field at a local target: `node site-extension/dist-tools/local-target.mjs --repo=<path to a clone> --port=<free port>`. It commits into that clone and, with `--push`, to its `origin`.
