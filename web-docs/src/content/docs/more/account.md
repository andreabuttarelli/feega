---
title: Account
description: Signing in to Feega is optional.
sidebar:
  order: 2
---

Everything works without an account. Signing in connects Feega to your account, for the cloud features that come later.

Sign in from the Feega logo menu in the editor: **Sign in to Feega** opens your browser. You can cancel while it waits. **Sign out** clears the session.

From a terminal, run `npx feega sign-in`. Your browser opens, you approve, and the browser hands the sign-in back to your computer by opening a one-time link on `127.0.0.1`: no browser setting is needed. The page that opens then says you can close the tab.

With `npx feega`, the session is stored on your machine in `~/.config/feega/session.json`, readable only by you. Nothing else about your project is sent.
