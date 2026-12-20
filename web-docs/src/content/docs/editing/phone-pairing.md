---
title: Pair a phone
description: Let the Feega mobile app reach the editor running on your computer over your Wi-Fi, with a one-time QR code and a switch that is off by default.
sidebar:
  order: 24
---

The Feega mobile app talks to the agents running on your computer. Pairing connects the two over your local network. It is off until you turn it on.

## Pair

1. Run `npx feega` or open the editor, then open `/phone-pairing` on the editor's address (for example `http://127.0.0.1:5199/phone-pairing`).
2. Switch on **Allow phone**. A QR code appears.
3. In the mobile app, choose this computer and scan the code. Both devices must be on the same Wi-Fi.

The code works once and expires after two minutes. Scanning it gives the phone a session that stays valid until you switch **Allow phone** off.

## What it opens

While **Allow phone** is on, Feega listens on your local network on a random port. Only a phone holding a session from a scanned code can connect. The phone sees the same chats and proposals the editor does, and can answer permission prompts, accept or discard proposals.

Switch **Allow phone** off and the port closes and every session ends. Closing the editor does the same. Nothing is exposed on the internet.

## Troubleshooting

| Message | Fix |
|---|---|
| This computer has no network address a phone can reach | Connect to Wi-Fi or Ethernet, then switch the toggle again. |
| The phone cannot connect | Join the same Wi-Fi, and allow incoming connections for Node in your firewall. |
| The code is refused | It works once and expires. Switch the toggle off and on for a new one. |
