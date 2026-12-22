---
title: Apps behind a login
description: Log in to your app once in the preview and stay logged in.
sidebar:
  order: 4
---

Feega shows your app through a local preview address. Pages behind a login work like in your
browser: log in once, inside the preview.

## Log in once

Use your app's own login form in the preview. The session is kept:

- after a reload or a change to your code;
- in every preview of the same project, and in every project tab of the desktop app;
- in the desktop app, across restarts.

Logging out from inside your app logs every preview out.

## How it works

The preview forwards requests to your dev server and adapts only what a different address would
break:

- session cookies are kept for the preview address, with the same name, path and expiry;
- redirects to your dev server stay in the preview;
- forms posted from the preview pass your framework's same-origin check.

Nothing changes outside local development: only your own dev server's address is adapted.

## Login providers (OAuth)

A login provider refuses to be shown inside the preview, so Feega takes the sign-in out of it.
There are two ways, depending on how your app starts the login.

### Started by your app's server

NextAuth, Supabase with a server, Rails, Laravel and Django redirect from the server to the
provider. Feega keeps the preview on a sign-in page and opens a Feega page in the browser. Press
**Continue to sign in** there: your app's own sign-in opens in a new tab, so the provider still
returns to the callback your app already allows, such as
`http://localhost:3000/api/auth/callback/github`. Nothing is added to the provider.

Keep the Feega tab open while you sign in. It passes the new session cookies to Feega within a
second, the preview continues signed in, and the tab tells you when you can close it. If that tab
is closed, Feega falls back to reading the cookies Chrome saves, which can take up to 30 seconds.
On a Mac the sign-in opens in Chrome, Edge, Brave or another Chromium browser even when Safari is
the default: Safari drops the session cookies of local addresses.

### Started by the page

Supabase without a server, Firebase and Clerk start the login from JavaScript and keep the session
in the page's own storage. Feega opens the provider in a small popup that belongs to the preview.
When the provider returns, the session is saved where the preview reads it, the popup closes and
the preview reloads signed in. No browser cookies are read.

Your provider must accept the preview address as a return address, for example
`http://127.0.0.1:*`. Many providers allow `localhost` only.

## What is tested

| Login | How the session is kept | Works | Tested on |
|---|---|---|---|
| NextAuth 4 with GitHub | Cookie, sign-in started by the server | Yes | `npx feega`, Chrome, 14/12/2026 |
| Supabase with SSR (`@supabase/ssr`) | Cookie, sign-in started by the server | Yes | `npx feega`, Chrome, 14/12/2026 |
| Supabase without a server (`supabase-js`) | Page storage, sign-in started by the page | Yes | `npx feega`, Chrome, 14/12/2026 |
| Clerk (React, development instance) | Page storage and Clerk's hosted pages | Yes | `npx feega`, Chrome, 14/12/2026 |
| Firebase Auth, `signInWithPopup` | Page storage | Yes | `npx feega`, Chrome, 14/12/2026 |
| Firebase Auth, `signInWithRedirect` | Page storage | No | `npx feega`, Chrome, 14/12/2026 |

Known limits:

- NextAuth 4.24.11 fails with GitHub on its own (`issuer must be configured`). Use 4.24.15 or later.
- Firebase: add `127.0.0.1` to Authentication → Settings → Authorized domains, and use
  `signInWithPopup`. `signInWithRedirect` keeps the pending sign-in in the page's session storage,
  which the popup does not share, so it ends signed out.
- A callback fixed on one port, such as `localhost:3000`, needs the app to run on that port.
- In the desktop app and in `npx feega` a page cannot set `document.domain`, because the app and the editor run in separate processes.
- The popup is tested in the browser editor (`npx feega`). The desktop app and VS Code are not
  tested yet.
