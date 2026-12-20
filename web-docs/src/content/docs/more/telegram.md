---
title: Telegram
description: Chat with your Feega agents and apply or skip proposals from Telegram.
sidebar:
  order: 31
---

Talk to your agents from your phone. The bot reaches the same computer you use in the editor, so it needs a computer that is on: a [host](/more/run-a-host/) started with `npx feega host`, the desktop app, or Feega Cloud.

## Connect

1. Open **Settings** at `oh.feega.app/app/settings/profile`.
2. Under **Telegram**, choose **Connect Telegram**.
3. Open the link. Telegram starts the bot, and the bot confirms.

The link works once and expires after ten minutes. Make a new one if it fails.

Send `/disconnect` to the bot, or choose **Disconnect Telegram** in settings, to unlink.

## Commands

| Command | What it does |
|---|---|
| `/projects` | Lists your projects. Tap one to make it active. |
| `/agents` | Lists the chats on the active project. Tap one to continue it. |
| `/disconnect` | Unlinks this Telegram from your account. |
| `/help` | Shows the list. |

Anything else you write goes to the active chat. With no active chat, the bot starts one with Claude Code on the active project.

The reply arrives as one message that updates as the agent writes. If the agent is still working after about 45 seconds, the bot says so and sends a message when it finishes.

## Proposals

Each new proposal arrives as a message with **apply** and **skip**. Apply accepts the proposal, skip discards it. The message then shows what you chose.

## When your computer is off

The bot answers "Your computer is offline". Start it with `npx feega host`, or use Feega Cloud, and send the message again.

Messages and pushes are checked about once a minute, so a proposal can take up to a minute to show up.
