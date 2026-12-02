---
title: Account
description: Signing in to Feega is optional.
sidebar:
  order: 2
---

Everything works without an account. Signing in connects Feega to your account, for the cloud features that come later.

Sign in from the Feega logo menu in the editor: **Sign in to Feega** opens your browser. You can cancel while it waits. **Sign out** clears the session.

From a terminal, run `npx feega sign-in`. Your browser opens, you approve, and the browser hands the sign-in back to your computer by opening a one-time link on `127.0.0.1`: no browser setting is needed. The page that opens then says you can close the tab.

If the browser does not reach your computer within 90 seconds, or you run `npx feega sign-in --device`, the terminal prints a short code and a link instead. Open the link on any device, sign in, and approve the code; the terminal signs in once you do.

With `npx feega`, the session is stored on your machine in `~/.config/feega/session.json`, readable only by you. Nothing else about your project is sent.
