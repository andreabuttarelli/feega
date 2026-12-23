---
title: Pair a phone
description: Pair the Feega mobile app with your computer once with a QR code. The pairing survives restarts, and you can remove a phone at any time.
sidebar:
  order: 24
---

The Feega mobile app talks to the agents running on your computer. You pair the two once, over your local network. The pairing lasts until you remove the phone.

## Pair

1. Run `npx feega` or open the editor, then open `/phone-pairing` on the editor's address (for example `http://127.0.0.1:5199/phone-pairing`).
2. Switch on **Allow a new phone**. A QR code appears.
3. In the mobile app, choose to scan a code and scan it. Both devices must be on the same Wi-Fi.

The code works once and expires after two minutes. The phone makes a key pair, keeps the private key in its secure storage and sends only the public key and its name. Every later connection proves that key by signing a fresh challenge from your computer, so nothing reusable travels over the network.

## Connect from anywhere with one QR

One code connects the phone on any network, not only your Wi-Fi. Sign in to the same Feega account on the phone and the computer.

1. On the computer, run `npx feega pair` in your project. It prints a QR code in the terminal and keeps the computer connected.
2. On the phone, open the Feega app, choose **use your computer**, then **scan the code**. The iPhone Camera works too: it opens the app, or oh.feega.app in the browser.
3. The phone shows **you're connected** with your open project. The computer prints the phone's name.

The code is a link on oh.feega.app. It works once and expires after two minutes. Scanning replaces typing a code and switching on remote access. A phone signed in to another Feega account is refused.

The phone connects again by itself later. When the computer is off or asleep, the phone says so and offers Cloud.

In the editor, open **Share** and choose **Your phone** (the first entry). A dialog shows the QR code, a countdown, and a new code by itself when the old one runs out. Each connected phone is listed with **remove**. When a phone connects, the dialog says so. **phone browsers** lists phones that use oh.feega.app in a browser: **sign out** turns off phone access for this computer, which signs every phone and browser out at once, and opening the dialog again turns it back on.

Every phone of the Feega app that you connect this way is listed on the computer with **Remove**. Removing it ends its live session at once, and its next try is refused. A phone that opens oh.feega.app in the browser is not listed yet: to cut it, turn off phone access for the computer in your account.

## It lasts

Quit the app, restart the editor or the computer, change Wi-Fi: the phone connects again by itself. It remembers the computer's addresses and its `.local` name, and the computer keeps the same port. When the computer is asleep or out of reach the app shows Reconnecting, then Can't reach your computer, keeps showing the last chats it saw, and keeps messages you write to send them once when the computer is back.

The app asks for a new scan only when the computer no longer knows the phone, and it says so.

## Control

The pairing page lists every paired phone with its name and last use. **Remove** ends that phone's live session at once and its key stops working. Removing a computer in the app removes the phone here too when the computer is reachable.

Feega listens on your local network only while a phone is paired or the pairing page has a code open. With no phone paired and no code open, nothing listens. Only the paired phone can read what the phone sees: the traffic is encrypted with keys derived from the paired keys, and the listener refuses any request that comes from a web page.

## Troubleshooting

| Message | Fix |
|---|---|
| This computer has no network address a phone can reach | Connect to Wi-Fi or Ethernet, then switch the toggle again. |
| Can't reach your computer | Join the same Wi-Fi, open Feega on the computer, and allow incoming connections for Node in your firewall. |
| This code expired | A code works once, for two minutes. Show a new code on the computer, then tap Try again. |
| This computer removed this phone | Pair again: scan a new code. |
