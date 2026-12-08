---
title: Feega Studio and the Chrome extension
description: Let clients edit the text of a live site and send it to GitHub. Studio runs in the browser at oh.feega.app, the Chrome extension runs on the site itself. In development.
sidebar:
  order: 8
---

Feega Studio lets a client change the copy of a site that is already live. The site stays in its repository: an edit becomes one commit, and your host redeploys the way it always does. Nothing is built or run for you. Studio and the Chrome extension show the same panel, so a client sees one product either way.

## Set it up

1. An admin opens **Sites** at `oh.feega.app/app/sites` and clicks **Connect GitHub**. The connection belongs to the team: content editors never connect GitHub, and commits are made with it. See [Team GitHub](/more/team-github/).
2. Register the site: its address, the repository (`owner/name`) and the branch.
3. Add the script to every page of the site, once: `<script src="https://oh.feega.app/feega-site.js" defer></script>`. The Sites page shows it with a **Copy** button. The script does nothing unless Studio frames the page.
4. Let Studio frame the site by sending the header `Content-Security-Policy: frame-ancestors https://oh.feega.app`.
5. Invite the client from **Team** with the **Content editor** role. They sign in and only see Studio, on the sites you registered.

## Edit

Open `oh.feega.app/studio`, choose the site, then a page. Click an outlined text on the page, or pick its field in the panel, and type. The page updates as you type. The panel shows `N changes`; **Send** commits them in one commit. The commit carries a `Feega-Editor` trailer with the name and email of the person who edited.

Without the script the panel still lists the page's texts from the repository and says the live page is not connected, so the form still works.

## The Chrome extension

The extension loads the same script into the page you open and shows Studio's panel in Chrome's side panel. Click the extension icon on a registered site, sign in, and edit. Build it with `node site-extension/build.mjs`, then in `chrome://extensions` turn on Developer mode and choose **Load unpacked** on `site-extension/dist`. It is not in the Chrome Web Store yet.

## What can be edited

Feega reads the text files of the repository and matches each text on the page to its literal in the code, including Markdown and front matter, JSON and YAML data files.

- **Solid outline:** the text appears once in the code.
- **Dotted outline:** the same text appears in several places, for example a header and a footer. Editing it changes every place.
- **Grey outline:** locked, for example because the text comes from a database. Dynamic text stays locked.

Before it commits, Feega reads the branch again. If a text changed in the repository since the site was deployed, or now appears in a different number of places, nothing is written. Special characters are escaped for each file type.

## Roles and access

- **Admin** connects GitHub, registers sites and invites people.
- **Developer** works in the editor and Cloud, and can **Preview as editor** from the Sites page.
- **Content editor** can only use Studio and the extension, on the registered sites. Content editors are free and do not use a seat.
- **Viewer** cannot edit.

See [Team roles](/more/team-roles/).

The extension never holds a GitHub token. It signs in to `oh.feega.app`, and every request names the site and is checked against the team's registered sites.

## Limits

Publishing today commits straight to the branch. There is no approval step yet, no shared draft between people and no scheduled publish.
