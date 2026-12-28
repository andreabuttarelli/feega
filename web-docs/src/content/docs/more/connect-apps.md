---
title: Connect apps
description: Connect Notion, Slack, Linear, Google Analytics, PostHog, Figma, GitHub and more to your team, and your agents use them.
sidebar:
  order: 8
---

Connectors link the apps your team already uses to Feega. One connection serves the whole team: nobody pastes a token, and connecting once covers every project and every teammate.

You need to be signed in to Feega. The rest of the editor works without an account.

## Open Connectors

- In an agent chat, press **+** and choose **Connectors**.
- Or press the blocks icon at the bottom of the left rail, above the phone and your account. In the phone layout it is the **connect apps** row of the more sheet.
- On the Feega phone app, press the blocks icon in the header of the chats. The list opens as a sheet and works without your computer on.
- In the chat layout, open Feego's menu or the Feega menu and choose **connect apps**.

The **Connect apps** dialog lists every app, with **Recommended** first. Search with **Search apps**, or narrow the list with the chips: All, Productivity, Communication, Design & media, Analytics and More. The count at the top right shows how many apps your team has connected.

## Connect and disconnect

Press **Connect** on an app. Feega opens the app's approval page in your browser, and the row changes to **Connected** once you approve. Press **Connected** to disconnect it.

Owners, admins and developers can connect and disconnect apps. Other roles see the list but cannot change it.

## Agents use connected apps

Your agents reach the connected apps of your team through two tools in the Feega MCP server:

- `feega_app_tools find` searches the tools of the connected apps, for example "pageviews last 7 days".
- `feega_app_tools run` runs one of them and returns its data.

The Growth agent reads analytics this way. Connect Google Analytics or PostHog, then ask Growth which page loses visitors. When no app is connected, it asks you to connect one from Connectors.
