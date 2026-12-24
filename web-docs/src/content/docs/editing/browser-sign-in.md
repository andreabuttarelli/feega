---
title: Use your browser sign-in
description: Open your app in the preview already signed in, with the session you have in Chrome, Safari, Firefox or another browser.
sidebar:
  order: 30
---

If your app sits behind a login, the preview and the Flows cards can use the session you already have in your browser. Nothing is copied until you pick a browser.

## Turn it on

The first time the preview opens for a project, Feega asks **Use your browser sign-in?** It also asks when a page redirects to a login page (`/login`, `/signin`, `/auth` and the like), answers 401 or 403, or when the path itself is a login path. The dialog lists the browsers found on your Mac, the default browser first: Chrome, Safari, Firefox, Brave, Edge, Arc, Opera, Vivaldi and Chromium. A browser is listed only if its app is in `/Applications` or `~/Applications` and its cookie store exists. Each row shows the browser's own icon, read from the installed app, and the system default is tagged. Pick one, or **Not now**.

Feega asks once per session. **Not now** is remembered for the project.

You can sync at any time from the browser icons on the right of the address bar. The first three browsers are inline; the rest are under the chevron. Click an icon and choose **Sync sign-in from …**. A green dot marks the synced browser.

In Flows, a card that landed on a login page shows **Sign in with your browser**, which opens the same dialog.

## It stays

After you pick a browser, Feega remembers the choice for the project. Each time you open the project, and each time the dev server restarts, it re-reads that browser's cookies for your app. There is no dialog and no confirmation. The cookie values are never stored on disk: they are read again each time, so they stay fresh.

If a page redirects to a login while a browser is chosen, the session may have expired. Feega re-reads the browser and reloads the page if the cookies changed. If the browser has no cookies for your app, the dialog says **Sign in to <your app address> in <browser> first**. Sign in there, then sync again.

## What is read

- Only cookies whose host matches the app the preview shows, for example `localhost`, `127.0.0.1` or your staging host. Cookies of every other site are never read, kept or sent.
- Only the cookie name, value and path are kept, in memory, for the project. They are not logged or sent to telemetry.
- The preview adds them to requests to your app, and only to your app. Cookies the app sets itself win over the synced ones, so logging out in the app works.
- Only the `Default` profile of Chromium browsers is read. For Firefox, the default profile from `profiles.ini` is read.

## When the login is not a cookie

Browser sign-in copies cookies only. An app that keeps its login or its data in the page, in `localStorage` or in IndexedDB, is not signed in by it, and the dialog does not open for a login form the page draws itself: it opens on a redirect to a login path, a 401 or 403, or a login path.

Sign in inside the preview instead. Clicks on the canvas select elements, so press P (Play) to type in the form and use the app. Each project previews on its own address, `127.0.0.1` and a port Feega remembers in `.feega-preview-origins.json` in your home folder, so what the app saves in the page is still there after a restart and no other project sees it. If another program holds that port, Feega says so in the log and uses a free one for that run: the page storage of the usual address is not reached until the port is free again.

## The Keychain prompt

Chrome, Brave, Edge, Arc, Opera, Vivaldi and Chromium encrypt their cookies. macOS asks for permission to read the browser's "Safe Storage" key from your Keychain. Choose **Always Allow**, so it asks only once. Feega then keeps the derived key in VS Code's secret storage, per browser, so later reads do not need the Keychain. If the key stops working, for example after the browser reset its key, Feega drops it and asks the Keychain again. If you refuse, nothing is synced. Firefox and Safari cookies are not encrypted, so there is no prompt.

## Safari and Full Disk Access

Safari keeps its cookies in a protected folder. macOS only lets VS Code read it after you give VS Code Full Disk Access. When the read is blocked, Feega says so and shows **Open Full Disk Access settings**. Turn VS Code on in that list, restart VS Code, then sync again.

## Forget it

Open the popover from a browser icon and choose **Forget … sign-in**. The stored choice, the cookies in memory and the cached key are all cleared at once.
