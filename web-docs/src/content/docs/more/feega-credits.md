---
title: Feega credits
description: Pick a monthly plan or buy a pack, then pick Feega as the provider in the editor. No coding agent to install, no API key to paste.
sidebar:
  order: 11
---

Feega credits pay for models that run on Feega. In the editor, **Feega** shows up in the provider menu next to Claude Code, Codex and the others. It needs a Feega account and a credit balance, and nothing else on your machine.

## Monthly plans and packs

1. Open **Settings > Billing** at [oh.feega.app](https://oh.feega.app/app/settings/billing).
2. Under **Feega credits**, pick a monthly plan (€20, €50 or €100 a month, for 2,000, 5,000 or 10,000 credits) or a one-time top-up of €10, €20 or €50 (600, 1,200 or 3,000 credits). In dollars the same prices give fewer credits: $20, $50 and $100 a month give 1,800, 4,500 and 9,000, and the top-ups of $10, $20 and $50 give 540, 1,080 and 2,700. A plan gives about 67 % more credits per unit of money than a top-up. A workspace keeps the currency it subscribed with. Only the owner of the workspace can buy.
3. Pay on the Stripe checkout page. The credits land on the workspace as soon as you come back, and at the latest within the hour.

A plan is separate from Pro and works without it. Switching up applies at once and you are charged the difference in credits. Switching down takes effect at the next renewal. **Cancel plan** stops it at the end of the month you paid, **Keep plan** undoes that.

Credits belong to the workspace, not to a person. A plan's credits for the month are spent first and expire when that month ends. Credits from packs never expire. Prices are shown + VAT: VAT is added at checkout.

## Use them in the editor

1. Sign in from the editor.
2. Open the provider menu in the AI panel and pick **Feega**. Its line shows the balance.
3. Ask as you would with any other provider. Agents run on Feega the same way.

Each request spends credits for the tokens it used, so a long conversation with a larger model costs more than a short one with a smaller one.

## When the balance runs low

Under 100 credits, the AI panel shows a low-balance notice with a button to your plan (or to the monthly plans if you have none), which opens the billing page. At zero, sending is blocked with a message that says so, with **Change plan** first and **Top up** second (**Monthly plans** if the workspace has none). The text you typed stays in the box. Your chats stay where they are. Top up, change plan, or switch to another provider, and carry on.

## Cloud machines

A cloud machine uses the same balance as the AI panel. While it runs it uses 20 credits an hour, charged by the minute. A machine that sleeps uses nothing. When the balance reaches zero, Feega commits your work in the project and stops the machine. You can keep working on your own computer for free.

Pro does not include credits. Credits come only from a credit plan or a pack you buy.

## How requests are sent and limited

The editor starts a small relay on 127.0.0.1 for each chat. The agent talks to the relay with a random secret that lives only for that chat. Your account token is added by the relay on each request and never reaches the agent, its logs or its files.

Credits are only spent from purchased plans and packs, never from free grants. Every workspace and every person has per-minute and per-day request limits, only listed models are sold, and the answer length is capped. A request you cancel is charged for what the model had already produced.

Models marked ZDR are not stored by the provider. The others may keep data for a limited time under their own terms. None may train on it.

If Feega is switched off on the server, it does not appear in the provider menu.

## What Feega credits do not cover

Credits do not touch your subscription. Providers you run with your own login, like Claude Code or Codex, keep using that login and spend nothing here.
