---
title: Feega credits
description: Buy credits once, then pick Feega as the provider in the editor. No coding agent to install, no API key to paste.
sidebar:
  order: 11
---

Feega credits pay for models that run on Feega. In the editor, **Feega** shows up in the provider menu next to Claude Code, Codex and the others. It needs a Feega account and a credit balance, and nothing else on your machine.

## Buy credits

1. Open **Settings > Billing** at [oh.feega.app](https://oh.feega.app/app/settings/billing).
2. Under **Feega credits**, pick a pack. Only the owner of the workspace can buy.
3. Pay on the Stripe checkout page. The credits land on the workspace as soon as you come back, and at the latest within the hour.

Credits belong to the workspace, not to a person, and they do not expire. Prices are shown + VAT: VAT is added at checkout.

## Use them in the editor

1. Sign in from the editor.
2. Open the provider menu in the AI panel and pick **Feega**. Its line shows the balance.
3. Ask as you would with any other provider. Agents run on Feega the same way.

Each request spends credits for the tokens it used, so a long conversation with a larger model costs more than a short one with a smaller one.

## When the balance runs low

Under 100 credits, the AI panel shows a low-balance notice with **Buy credits**, which opens the billing page. At zero, sending is blocked with a message that says so and the same button. The text you typed stays in the box. Your chats stay where they are. Buy credits, or switch to another provider, and carry on.

## How requests are sent and limited

The editor starts a small relay on 127.0.0.1 for each chat. The agent talks to the relay with a random secret that lives only for that chat. Your account token is added by the relay on each request and never reaches the agent, its logs or its files.

Credits are only spent from purchased packs, never from free grants. Every workspace and every person has per-minute and per-day request limits, only listed models are sold, and the answer length is capped. A request you cancel is charged for what the model had already produced.

If Feega is switched off on the server, it does not appear in the provider menu.

## What Feega credits do not cover

Credits do not touch your subscription. Providers you run with your own login, like Claude Code or Codex, keep using that login and spend nothing here.
