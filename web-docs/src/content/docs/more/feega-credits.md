---
title: Feega credits
description: Pick a monthly plan, then pick Feega as the provider in the editor. No coding agent to install, no API key to paste.
sidebar:
  order: 11
---

Feega credits pay for models that run on Feega. In the editor, **Feega** shows up in the provider menu next to Claude Code, Codex and the others. It needs a Feega account and a credit balance, and nothing else on your machine. When you are not signed in, its row says **sign in**: click it to open the sign-in page.

## Monthly plans

1. Open **Settings > Billing** at [oh.feega.app](https://oh.feega.app/app/settings/billing).
2. Under **Feega credits**, pick a monthly plan: €20, €50 or €100 a month, for 2,000, 5,000 or 10,000 credits. In dollars, $20, $50 and $100 a month give 1,800, 4,500 and 9,000 credits. A workspace keeps the currency it subscribed with. Only the owner of the workspace can buy.
3. Pay on the Stripe checkout page. The credits land on the workspace as soon as you come back, and at the latest within the hour.

Every plan includes live links, comments, roles and unlimited seats. Switching up applies at once and you are charged the difference in credits. Switching down takes effect at the next renewal. **Cancel plan** stops it at the end of the month you paid, **Keep plan** undoes that.

Credits belong to the workspace, not to a person. A plan's credits for the month are spent first and expire when that month ends. Extra credits left from earlier purchases never expire and are spent after the plan's. Prices are shown + VAT: VAT is added at checkout.

## Use them in the editor

1. Sign in from the editor.
2. Open the provider menu in the AI panel and pick **Feega**. Its line shows the balance.
3. Ask as you would with any other provider. Agents run on Feega the same way.

Each request spends credits for the tokens it used, so a long conversation with a larger model costs more than a short one with a smaller one.

## Models

The model menu lists them by maker, with about how many credits a typical edit costs. New models reach Feega Cloud gradually, and the menu shows the ones you can use now.

| Maker | Models |
| --- | --- |
| Anthropic | Claude Opus 5.6, Claude Sonnet 5.6, Claude Haiku 5.5 |
| OpenAI | GPT-6.3 Astra, GPT-6.2 Sol, GPT-6 Luna |
| Google | Gemini 4 Neon, Gemini Helium |
| DeepSeek | DeepSeek V4.1 Flash |
| Z.ai | GLM 5.4, GLM 5.3 Flash |
| Free | Nemotron 3.5 Lightning, Flint v1.1, Beam 1.0 Contributor, Glyph Cluster |

The menu opens with **Popular**: the three models used most on Vercel AI Gateway that day, among the ones Feega offers. The ranking is [Vercel's public leaderboard](https://vercel.com/docs/ai-gateway/leaderboards), licensed CC BY 4.0. It measures use, not quality. If it does not answer, the group is not shown. **New** marks a model that came out in the last two weeks.

The free models spend no credits, but you need at least one credit in the balance to use them. They read text only, not pictures. Their providers can limit them at busy times, start charging for them or withdraw them, and a model that is no longer free leaves the menu.

Claude runs on Claude Code, every other model on OpenCode. Picking another maker in a chat starts a new session and passes the conversation on as text. DeepSeek and GLM run on providers based in the US or Europe, never on their maker's own servers. A new chat goes to the cheapest of them that is available, and you are charged from that provider's price.

On a cloud machine a new chat starts on DeepSeek V4.1 Flash once it is in your menu. A model you pick takes its place, and chats you already have keep theirs. On your own computer a new chat starts as before.

## When the balance runs low

Under 100 credits, the AI panel shows a low-balance notice with a button to change your plan (or to see the monthly plans if you have none), which opens the billing page. At zero, sending is blocked with a message that says so, with the same button. The text you typed stays in the box. Your chats stay where they are. Pick a plan, change it, or switch to another provider, and carry on.

## See what you have used

The ring at the bottom of the sidebar shows your fullest provider: blue, amber from 80%, red at the limit, grey when nothing is known. Hover it to read each provider's number, and click it to open **usage**.

**usage** opens on a graph by day, week or month, with one line for each provider's tokens. Pick one to see its input and output tokens, and press **show** beside **cached** to add the cached ones. **Feega credits** shows the credits used instead.

Under the graph:

- **Feega**: the credits left, how much of the month is spent and when it renews.
- **Claude Code and Codex**: their own limits and reset times, once a chat with them is open. Feega asks at most once a minute, and the question uses no model tokens.
- **Agents that report a cost**, such as Claude Code and OpenCode: what they report for the chats run in Feega on this computer, since the date shown. On a subscription it reads **worth about … at API prices**: it is not money you spent.
- Other providers do not share their limits.

Tokens are counted from the answers of Claude Code, Codex, OpenCode, Gemini CLI and Feega, in Feega only, on this computer. Only numbers and model names are kept, never chats. What you run in a terminal is not counted. OpenCode, and Feega models other than Claude, report only the last step of each answer, so their count is lower than the real one. Other agents send no numbers Feega can count.

In Feega Cloud only Feega credits are shown. People who open a shared link never see your usage.

## Cloud machines

A cloud machine uses the same balance as the AI panel. The plan sets its size, and the size sets what it uses while it runs, charged by the minute:

| Plan | Computer | Credits an hour | Hours a day |
| --- | --- | --- | --- |
| Starter | Standard, 2 CPUs and 4 GB | 5 | 12 |
| Plus | Large, 4 CPUs and 8 GB | 10 | 18 |
| Max | XL, 4 CPUs and 16 GB | 15 | No limit |

After a plan change, a project moves to the new size the next time it wakes up, and keeps its files. A machine that sleeps uses nothing. When the balance reaches zero, Feega commits your work in the project and stops the machine. You can keep working on your own computer for free.

Feega Teams, which some workspaces still have from before, does not include credits. Credits come only from a monthly plan.

## Where agents answer

The agent works where the project is. On your computer, your own Claude Code, Codex or OpenCode answers; in Feega Cloud, only Feega AI answers, paid with your workspace's credits.

## How requests are sent and limited

The editor starts a small relay on 127.0.0.1 for each chat. The agent talks to the relay with a random secret that lives only for that chat. Your account token is added by the relay on each request and never reaches the agent, its logs or its files.

Credits are only spent from purchased credits, never from free grants. Every workspace and every person has per-minute and per-day request limits, only listed models are sold, and the answer length is capped. A request you cancel is charged for what the model had already produced.

Every paid model except Claude Opus 5.6 is marked ZDR (zero data retention): the provider does not store your prompts. Claude Opus 5.6 may keep data for a limited time under Anthropic's terms. No paid model may train on it. The free models give neither promise: their providers may keep your prompts and code and use them to improve their models.

If Feega is switched off on the server, it does not appear in the provider menu.

## What Feega credits do not cover

Credits do not touch your subscription. Providers you run with your own login, like Claude Code or Codex, keep using that login and spend nothing here.
