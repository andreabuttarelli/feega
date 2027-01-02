---
title: Edit on your phone
description: Open the Feega editor on a phone and use your live page, pages, boards and Feego with one thumb.
sidebar:
  order: 32
---

On a screen up to 600 px wide, or a phone turned sideways, the editor is laid out for the phone. Wider screens keep the desktop editor. It is the same editor: from Feega Cloud, from a host you paired, or from the Feega app.

## Connect by signing in

Sign in with the same Feega account on your computer and in the Feega app. While Feega is open and signed in on the computer, on its home screen too, the phone finds it and shows its chats. Nothing to scan. The app keeps looking while it is on screen.

With more than one computer on, the phone takes the one you used last, and the others stay in the list. Opening the list never starts a Cloud machine. In the Feega app, a message to a chat of a Cloud project wakes that project.

When a phone connects, the computer says so and offers **Remove**. A removed phone stays out until it scans the code again.

Signing in is the whole confirmation: your phone, tablet or browser gets the chats, your page, the files and your projects at once, with nothing to click on the computer. So keep your account as safe as the computer. Teammates and other accounts cannot connect this way. A computer with an older Feega still keeps its editor closed: update Feega on it.

A signed-in browser is not a paired phone, so there is nothing to remove on the computer: sign out of Feega in that browser and close its tab.

To connect with the code only, turn off **Connect my devices** in the settings. The code works with the setting on or off. Turning phone access off for the computer keeps it off, and so does `npx feega host revoke` until you ask for the code again.

## On iPad

In the Feega app on iPad, a window wider than 600 px opens the desktop editor with chat and views when you open the app with a paired computer online, or open a chat from it. Resizing never switches screens: the open chat or editor stays, and the editor changes to its phone layout when the window gets narrow.

## Your other computers

On the home screen of the Feega app, each other computer on your account has its own section, named after the computer, with **online** or **offline** on the right. Under it are its recent projects, and the first six show first with **all projects** below. A project that is open there says **open**. Click a project to open its editor in a new window on this computer; a project that is closed there is opened there first when Feega is running, and a second click brings its window forward. The project, dev server and agents stay on that computer. An offline computer shows its last projects dimmed and not clickable.

A computer with an older Feega shows one row, **open what is running there**.

If you close a project or quit Feega on a Mac while other devices are connected to it, Feega asks first, because closing disconnects them.

If it cannot open, the home says what to do: on that computer, open the project and click the phone icon, or update Feega there. In the browser, **Open** on a computer's row at `/app/hosts` does the same.

## The same chat

A chat open on your computer and on your phone is the same chat, live: the same messages in the same order, replies as they are written, and questions that close everywhere once you answer one. After the phone sleeps or loses the connection, it catches up. The phone keeps the chats you opened, encrypted, shows them at once, and clears them when you sign out or unpair. Opening a chat on the phone does not change what your computer shows.

A chat you open on the computer shows on the phone before its first message, with a short note on top, such as **Giulia joined**. Write the first message from either side and it is still one chat. Both sides need a current version of Feega.

## Chats of your other projects

A paired phone also lists the chats of the other projects you have opened in the Feega app on that computer, or of every `--root` folder of `feega host`. You can read them and their pictures without opening the project. With the Feega app running on your computer you can write in them too, and that does not start the project's dev server. The app opens that project in the background, without leaving the one you are on, your message shows as waiting and is sent once, and the answer streams into the same chat. If the project cannot open yet, the phone keeps your message, keeps trying while it is connected, and lets you take it back. At most three projects stay open this way; a fourth waits until one is idle. The app closes one after 10 minutes with nothing running and no phone connected, unless you have switched to it. With `npx feega` or `feega host` they are read only: open the project on your computer to write there. The list is the one of the sidebar on your computer and follows it live: same titles, groups, pins and what each agent is doing. Chats older than seven days wait under **older chats**. Deleted chats are not listed. Removing a project from your recent projects, or unpairing the phone, ends access. Guests, share links and teammates never see them.

## The page

Your page fills the screen at the phone's own width, live, not a shrunken canvas. It opens in **use** mode: scroll and follow links as a visitor would. The pen button at the top right switches to **edit** mode, where a tap selects an element, and the hand returns to use mode.

## The bars

The top bar has the way back to your projects, the page name and its state (`saved`, `saving` or `not saved`), the mode switch and share. Tap the page name to open your project.

The bottom bar has **pages**, **boards**, **Feego** in the middle, **flows** and **more**. Pages, boards and flows open your project at that list. Feego opens the chat. More opens the sheet described below.

## The chat

The face and name at the top of a chat open its **avatar** (shape and colour) and **routines**, where you turn each one on or off. **+** in the message field adds files and pictures, connects apps and picks the provider and model.

## Your project

Tap the page name, or **pages**, **boards** or **flows** in the bottom bar, to open your project. Each page, board and flow is a card, and the one you are on has an orange outline. A page shows a picture once you have opened it, and until then its name on the page's own colour. Under a page you see when it was last edited, or **working now** while an agent edits it; the address appears only when two pages share a name. Tap a card to open it. With more than twelve cards a search field appears. **new page** asks for a name and opens the page; **new board** opens an empty board.

## Boards

A board opens fitted to its content and fills the screen. Drag with one finger, on empty space or on an item, to move around; a lift keeps it gliding, pinch with two fingers to zoom, and move both fingers together to pan. Tap an item to select it: the board zooms to it, and a card opens with its text, duplicate, delete and a field to ask Feego about it. The orange **+** adds a note, a picture, a link, or a page of your app.

## Flows

A flow is a path from top to bottom: where it starts, then each step with its picture. Tap a step to open its page. Pick another flow from **flows** in your project.

## More

The **more** sheet holds the page name and address, back, forward and reload, a **go to** list for the design system and data, appearance, undo and redo, the live link, open in browser, **publish** and the Feega menu with settings and your account.

## Back

The back gesture on iPhone and the back button on Android close the open sheet first. Only with no sheet open do they leave the page.

In the left bar (browser, `npx feega`, macOS, Windows and Linux apps), the phone popover includes an **iOS / Android** switch: **iOS** always shows one QR code, and **Android** shows a **coming soon** placeholder until the Android store link is published.

One code does both: with the app installed it opens the app and connects the phone; without it, the page it opens offers the app, to install and then scan the code on your computer again. While the code is made the popover says **getting your code**. Signed out, the page code stays and the popover says **Sign in to connect this computer** with a **sign in** button; when phone access is off or failed it says **Turn on to connect this computer** with a **turn on** button. The code connects the app to this computer when both use the same Feega account, and the popover says **iPhone connected**.
