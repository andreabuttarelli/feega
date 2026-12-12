---
title: Use your browser sign-in
description: Open your app in the preview already signed in, with the session you have in Chrome or Safari.
sidebar:
  order: 30
---

If your app sits behind a login, the preview and the Flows cards can use the session you already have in your browser. Nothing is copied unless you ask.

## Turn it on

The first time the preview opens for a project, Feega asks **Use your browser sign-in for this app?** Pick Chrome or Safari (only the browsers installed on your Mac are listed), or **Not now**. Each project remembers the answer and never asks again.

You can sync later from the browser icons on the right of the address bar. Click an icon and choose **Sync sign-in from Chrome** (or Safari). Brave, Edge and Arc are under **Other browsers**.

A small green dot on the icon shows which browser is synced. The page reloads signed in.

## What is read

- Only cookies whose host matches the app the preview shows, for example `localhost`, `127.0.0.1` or your staging host. Cookies of every other site are never read, kept or sent.
- Only the cookie name, value and path are kept, in memory, for the project. They are not written to disk, logged or sent to telemetry.
- The preview adds them to requests to your app, and only to your app. Cookies the app sets itself win over the synced ones, so logging out in the app works.
- Only the `Default` profile of the browser is read.

## The Keychain prompt

Chrome, Brave, Edge and Arc encrypt their cookies. macOS asks once for permission to read the browser's "Safe Storage" key from your Keychain. Choose **Allow**. If you refuse, nothing is synced.

## Safari and Full Disk Access

Safari keeps its cookies in a protected folder. macOS only lets VS Code read it after you give VS Code Full Disk Access. When the read is blocked, Feega says so and shows **Open Full Disk Access settings**. Turn VS Code on in that list, restart VS Code, then sync again.

## Forget it

Open the popover from the browser icon and choose **Forget Chrome sign-in** (or the name of the synced browser). The cookies are dropped from memory at once. They are also gone when you close the editor.

## Limits

Safari is not read on other systems than macOS. Browser profiles other than `Default` are not offered yet.
