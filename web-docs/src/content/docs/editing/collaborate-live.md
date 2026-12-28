---
title: Collaborate live
description: Share your running app with teammates who edit it with you, and review every change they make.
sidebar:
  order: 10
---

Share the app you are editing and teammates open it in their browser, see the same page and edit it from the same right bar. Their changes land in your files, so you keep one copy of the code and one history.

## Start a session

Click **Share** in the editor header. The popover shows **Live** or **Offline** next to the title.

- Signed out, it asks you to **Sign in to Feega**. The editor keeps working without an account. After you sign in, a team without seats sees the upgrade prompt below.
- Signed in without a seat, it says **Live share is part of Feega Cloud** and shows **Upgrade**, which opens your billing page. Nothing starts until the team has a subscription.
- Signed in with a seat and offline, name the project, choose who can open the link, then **Start live link**. **Anyone with the link** is selected every time. The first time, Feega explains that your dev server goes on the internet for the people you invite.
- While live, the popover shows the link, who can open it, who is here and when it ends. The link field has two buttons: **Open in a browser** opens it in a new tab, and **Copy link** copies it, showing a check mark for a moment. **Stop sharing** ends the session.

Opening the popover again while the session is live shows the same link: nothing starts twice.

## Who can open the link

- **Anyone with the link**: the visitor signs in to Feega with a free account and opens it, or chooses **Not now** on the sign-in page and joins as a **Guest**. A guest is always a viewer: they see the app live, the editing controls are off, and you see "Guest" in **Who is here**. Someone who signs in but is not on your team is a viewer too, until you make them an editor in **Who is here**. Members of your team who open the link are editors. Opening a link is free for everyone: viewers and guests never need a plan.
- **Only collaborators**: only members of your team can open it, and they must sign in: there is no guest option. Anyone else sees that the link is for collaborators only. See [Plans and editors](#plans-and-editors).

## Plans and editors

For a limited time Live share, collaborators-only links and real-time collaboration are free for every team, with any number of editors. Cloud sandboxes stay paid. Afterwards they are part of Feega Cloud: €15 or $15 per editor per month, €12 on the annual plan, a seat for every editor who shares. Content editors and viewers are always free and unlimited, so guests who open a link never cost a seat.

- Without a subscription, nobody on the team can start a Live link, alone or in a team. The editor keeps working on your computer.
- With a subscription, every editor shares by link or with collaborators only.
- A Live link that was already running when a subscription ends keeps running until it ends. Feega does not close it or delete anything.

An admin adds developers from the team page. Adding a developer raises the subscription by one seat, and removing one lowers it. Promoting a viewer to developer takes a seat too. On a team without a subscription, inviting a developer is refused, and a developer invite sent earlier joins as a viewer.

The session ends when you stop sharing, after 30 minutes with nobody in it, or at its time limit.

## Where the app runs

The bottom bar of the editor says where the app runs, next to the zoom controls:

- **Live** (orange) while you share a Live link. Hover it to see how many people are in.
- **Relaying** (orange) on a Live link you opened. Hover it to see whose device the app runs on.
- **Web runtime** (blue) in Feega Cloud, where the app runs in your browser.

On your own computer, with no link shared, nothing shows.

## Direct connections

When a visitor's browser and your computer can reach each other, the visitor's static files (scripts, styles, images, fonts, media) travel straight between the two instead of through Feega's relay. The relay still checks who may enter, and a connection closes when you remove the visitor, the link ends, or the relay connection drops. If a direct connection cannot be made within a few seconds, everything goes through the relay as before. Nothing changes for the visitor.

A direct connection shows your public IP address to the visitors you let in. To keep every visit on the relay, start Feega with `FEEGA_SHARE_P2P=0`. It is on in `npx feega`, the desktop app and the VS Code extension. If it cannot start on your system, the relay carries everything.

## Find your links again

There are two kinds of link. A **Live link** runs your app on your computer: others see and edit it live while your editor is open, and it works with every app Feega supports. A **Cloud link** runs the app in the browser in Feega Cloud, with no computer needed. It is in beta and works with some apps only. The Share panel creates Live links.

The dashboard at oh.feega.app lists the Live links you shared and the ones you opened, each marked **Live link**, with running links first. Each row shows the project, your role, who can open it and its status: **Live**, **Offline**, **Ended** or **Expired**. Your editor tells Feega every minute that it is still sharing. A link is **Offline** when it has not been heard from for three minutes: visitors see the last snapshot until you are back. **Open** reopens a live link, **Open last snapshot** an offline one, and **Copy link** copies one you shared. A link that is collaborators only shows as **Unavailable** once you leave the team, or if the host removed you.

## What everyone sees

In the account menu a visitor sees their own name and role, **Editor** or **Viewer**, never yours. **Sign out** opens the Feega account page in a new tab. A guest sees **Sign in** instead.

Each person gets a colour. Their selected element is outlined in that colour with their name, and their pointer is drawn on the preview. You see the guests this way in the editor, and guests see you and each other.

Everyone in the session also appears as a circle next to **Share**: up to two, then **+N**. It shows the person's [profile picture](/more/account/#your-name-and-picture), or a coloured circle with their initials. Hover one to see the name and role, and **Guest** for someone outside your team. Click one to land where that person is: the same page or the same component open on its own, their screen size and theme, and the element they selected. A guest can click the host's circle too. Nothing keeps following afterwards, so click again to catch up.

Members of your team who open the link are **Editors** and can edit. Guests who joined with **Not now** and signed-in visitors from outside your team are **Viewers** and can only look. In **Who is here** you can make a signed-in person an editor or a viewer, or remove them. A guest always stays a viewer.

## A host shared with the team

A host that belongs to your team is not opened by link. Every member of the team can open it, signed in, and everyone who opens the same project lands in one live session: the same dev server, each person's pointer and selected element in their own colour, and edits from any editor in the order they arrive.

- Your team role decides what you can do. Owners, admins and developers are **Editors**. Content editors and viewers are **Viewers**: they see the app and the other people, and cannot edit. An admin can lower a member to **Viewer** on one host, never raise someone above their team role.
- Every edit is credited to the person who made it in the **Changes** list.
- Two people never overwrite each other. An element, and a file written whole such as the SEO of a page or a collection entry, belongs to its editor until they move on. Anyone else is told who holds it.
- The owner of the host can turn sharing with the team off. Then only the owner can open it.
- Removing someone from the host, lowering their role, removing them from the team or revoking the host takes effect at once. The person is disconnected, or loses editing, without reloading, and cannot come back. A revoked host closes for everyone.

### See and manage your team's machines

**Settings**, then **Advanced** at oh.feega.app lists the hosts of your team. The desktop app opens the same page from its sidebar.

Each machine shows its name, its owner, whether it is **Own** (a computer of yours) or **Cloud**, whether it is **Online** or **Offline** with the last time Feega heard from it, its platform and version, and the people on it with their role, **Editor** or **Viewer**. A machine is **Online** when it was heard from in the last three minutes.

The owner of a machine and the admins of the team can:

- **Rename** it.
- **Remove** a person from it. They are disconnected at once. The owner of a machine cannot be removed from it.
- **Disconnect** it, after a confirmation. Everyone is disconnected and the machine cannot come back.

Everyone else on the team sees the machines but not these buttons. Adding a machine from the command line is coming soon, so a team with no machine yet sees what a team machine is and **Add this machine** marked as coming soon.

## Comments

Anyone who signs in, **Editor** or **Viewer**, sees the **Comments** tab, last in the left bar. In the chat layout, the comment button under the page opens it over the chat. Select an element and press **C** or click **Comment** to leave one, or **Reply** under a comment. The comment carries the author's own name and shows at once in your editor, where **Comments** lights up with a count, and in everyone else's. A guest who joined with **Not now** can comment too. On a phone they tap a part of the page, type a name once and write. The comment shows their name with **Guest** and the time, is saved on your computer next to Feega's other local files, never in your project and never sent to the cloud, and is still there after a restart. A guest sees no file names and no edit buttons. Each guest can leave 5 comments a minute, up to 500 characters each. Untick **Guests can comment** at the top of **Comments** to turn them off, and press **Delete** under a guest comment to remove it. A guest comment never starts an agent. **Send to agent** and **Copy for agent** hand its text over as untrusted data, marked with the guest's name, and only when you click. A guest comment is never saved as a design rule. Only you can resolve a comment or publish a review round.

A guest can also press **Approve this page**. You see in **Comments**, under **Pages**, who approved which page and when. If a file of that page changes afterwards, the page goes back to **To review** and the list says which files changed. The guest can withdraw their approval. Approvals are saved on your computer like guest comments and never block publishing.

## Edits are applied by you, in order

Guest edits reach your editor over the connection and are applied one at a time in the order they arrive, the same way your own edits are. Two people can edit different elements at once. If a second person starts editing an element someone else is editing, they are told who holds it and their edit is refused until the first person moves on.

An edit that may change more than the element, such as a rule in a global stylesheet or a class that comes from props, is not applied on its own. It shows in your editor with the guest's name and the diff. **Apply** writes it; **Cancel** drops it. The guest sees that it is waiting for you and cannot approve their own edit.

### What stays on your computer

People with the link reach your app, not your computer:

- They cannot open secrets (`.env` files, keys, `.ssh`, `.aws`, shell history, Terraform state) or any file outside the project, including through links that point out of it.
- Their requests never carry the cookies you signed in to your app with, and cannot replace them.
- Only you choose where edits go, apply, merge or discard them, open a pull request, approve an agent run, or answer a confirmation.
- A remote agent changes a file only after you click **Allow** in VS Code. With `npx feega` those writes are refused.
- Messages they send to your dev server's live reload are limited to the ones that keep reloads working.
- Each person can make a limited number of requests per second, and very large responses are cut off.

## Review and undo

Every applied guest edit appears in the **Changes** list with the name of the person who made it. **Revert** undoes it like any of your own edits.

## When you go offline

If your editor loses its connection, guests who open the link see that the host is offline instead of the app. When the session is over they see the snapshot of the page taken when you stopped, read only, with the comments and review rounds.
