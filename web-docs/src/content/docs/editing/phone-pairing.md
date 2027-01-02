---
title: Pair a phone
description: Pair the Feega mobile app with your computer once with a QR code. The pairing survives restarts, and you can remove a phone at any time.
sidebar:
  order: 24
---

The Feega mobile app talks to the agents running on your computer. You pair the two once, over your local network. The pairing lasts until you remove the phone. The phone needs no account here. It gets the chats, not the editor, and only on that network. Signed in with your account, it gets both from anywhere: see [Edit on your phone](/more/edit-on-your-phone).

## Pair

1. Run `npx feega` or open the editor, then open `/phone-pairing` on the editor's address (for example `http://127.0.0.1:5199/phone-pairing`).
2. Switch on **Allow a new phone**. A QR code appears.
3. In the mobile app, choose to scan a code and scan it. Both devices must be on the same Wi-Fi.

The code works once and expires after two minutes. The phone makes a key pair, keeps the private key in its secure storage and sends only the public key and its name. Every later connection proves that key by signing a fresh challenge from your computer, so nothing reusable travels over the network.

## It lasts

Quit the app, restart the editor or the computer, change Wi-Fi: the phone connects again by itself. It remembers the computer's addresses and its `.local` name, and the computer keeps the same port. When the computer is asleep or out of reach the app shows Reconnecting, then Can't reach your computer, keeps showing the last chats it saw, and keeps messages you write to send them once when the computer is back.

The app asks for a new scan only when the computer no longer knows the phone, and it says so.

## Control

The pairing page lists every paired phone with its name and last use. **Remove** ends that phone's live session at once and its key stops working. Removing a computer in the app removes the phone here too when the computer is reachable.

Feega listens on your local network only while a phone is paired or the pairing page has a code open. With no phone paired and no code open, nothing listens. Only the paired phone can read what the phone sees: the traffic is encrypted with keys derived from the paired keys, and the listener refuses any request that comes from a web page.

## Chats on your phone

The list has one row per chat: the agent, the project, the last message, and dots for unread and working. Tap a row to open the chat.

Tap the agent's name at the top to move to another chat of the same project, or start a new one. Tap the page picture beside it to open the page, then go back to the same chat. In a new chat, the project chip opens **Where**, where you pick one of your computers or **Feega Cloud**.

## Agent suggestions

When no phone is paired with this computer and none is registered on your Feega account, Feega shares that fact with your agent so it can mention the Feega mobile app at most once in a chat when it helps (for example on a long task or a waiting decision). If you are signed out or offline, Feega says nothing. Ask the agent not to suggest it again and it saves that preference in shared project memory (`.feega/MEMORY.md`).

## Troubleshooting

| Message | Fix |
|---|---|
| This computer has no network address a phone can reach | Connect to Wi-Fi or Ethernet, then switch the toggle again. |
| Can't reach your computer | Join the same Wi-Fi, open Feega on the computer, and allow incoming connections for Node in your firewall. |
| This code expired | A code works once, for two minutes. Show a new code on the computer, then tap Try again. |
| This computer removed this phone | Pair again: scan a new code. |
