---
title: Feega Cloud
description: Open a GitHub repo in the browser and design it in the Feega editor, with nothing installed.
sidebar:
  order: 7
---

Feega Cloud runs your app and the Feega editor in a browser tab, from [oh.feega.app/app/projects](https://oh.feega.app/app/projects), the projects page of your team. Signing in on oh.feega.app shows the downloads first, so open that address directly. Nothing is installed on your computer. Any signed-in user can open it. It is in early development, can be unstable and supports only some apps: the first time you open it, Feega says so. For the full experience use Feega on your computer, and share a **Live link** from there to collaborate in real time. Live links come with every Feega Cloud plan. A link that opens an app in the browser is a **Cloud link**.

## Price

Feega Cloud plans are Starter €20, Plus €50 and Max €100 a month (in US dollars: $20, $50 or $100). One price covers the whole team, seats are unlimited, and plans are monthly only. Every plan gives AI credits and projects that run in the cloud, shared by the team. Sharing, including live links, real-time collaboration, comments and roles, comes with every plan. Editors and viewers are included, and a live link holds 3, 5 or 10 collaborators at once, by plan. Promotion codes work at checkout. Changing or cancelling a Cloud plan is on the Billing page of the web app; plans bought on iPhone are managed in the App Store and unlock the same sharing. See [Collaborate live](/editing/collaborate-live/) for how this applies to sharing.

## Open a repo

1. Sign in to Feega, then sign in with GitHub, or continue without GitHub for public repos.
2. On the projects page, choose **Open a GitHub repo in the browser**, pick the repository, then the branch. The old address `/app/cloud` and its links keep working.
3. The app opens in a new tab, starts in the browser and shows the editor alone. The project actions live in the Feega menu: **Use with local agent**, **Download patch**, **Open pull request**, **Connect GitHub**, **Reboot VM** and **Back to projects**.

Vite, SvelteKit and Next.js apps run. Recent repos stay on the projects page.

## New project

1. On the projects page, choose **New project**, then a framework (Next.js, Nuxt, SvelteKit, Astro, React with Vite or Vue with Vite), a template (Blank, Landing, Portfolio or Dashboard) and a name. These are the same choices as in the desktop app.
2. The project starts in a new tab, in the browser, from the template files. Nothing is created on GitHub and GitHub does not need to be connected.
3. **Save to GitHub**, in the Feega menu and in the notice at the bottom left, creates a private repo with the project's name in your GitHub account and pushes the current files as its first commit. If GitHub is not connected, it opens the connection in another tab and carries on here once you are connected. The project then reopens from the repo like any other.

Until you save, the project exists only in the tab: it counts as unsaved changes, and **Download patch** gives every file as a patch. If GitHub refuses to create the repo, Feega says so and links to GitHub, where you can create an empty repo and push the patch.

## Where it runs

Feega Cloud opens a project in a remote sandbox on every device, a computer or a phone. Opening the project card goes straight to it. If a live session of the project already exists, you join it instead.

The editor and the chat open first, while your files arrive and the site gets ready. Feega answers what you write right away, with your team's credits. A request that needs your files, or that has an attachment, leaves by itself when the project is ready. Both stay in the same chat. A chat in Cloud is seen only by who wrote it; what it changes stays visible to the team. If you reload the page before the project is ready, the answers you got so far are lost.

In a Cloud chat you can add pictures from the plus menu, paste or drop them. They can be PNG, JPEG, WebP or GIF, up to four in a message and 4 MB each after shrinking; a phone shrinks them to 1568 px before sending. Each picture shows a small preview you can remove, progress while it goes up, and a clear error that keeps your text and other pictures if it cannot be sent. Reopening the chat shows the pictures with the full screen viewer. When the chat moves on to the open project, its pictures go with it. Deleting the chat or the project removes them, and a picture never sent in a message goes after a day. If pictures are not enabled, the chat says it takes text only.

When the sandbox is not available, for example because of a usage limit or maintenance, the project opens in the browser as before. To choose, add `?runtime=browser` to the project address to run in the browser, or `?runtime=sandbox` to run in the sandbox.

When your team reaches its usage limit while a machine is running, the editor says so ten minutes ahead and the machine sleeps after Feega saves your work. The project page explains why it stopped when you come back.

If the connection drops, the editor says **You are not connected** and takes no edits until it is back. If the project went to sleep meanwhile, coming back to the tab opens it again. A tab nobody touches stays asleep and shows **Open again**. Edits that were on their way when the connection dropped are listed, so you can check them.

**Save to GitHub** and **Open pull request** are in the **Changes** tab, and under **more** on a phone. A red bar at the top says when your work is not saved, and why.

## Restart the app

Click the status dot left of the address bar, the same menu as in the editor on your computer:

In the chat layout, open **...** in the pill and choose **app**.

- **Restart app** stops the dev server and starts it again. Your files and edits stay.
- **Reinstall dependencies & restart** deletes `node_modules`, installs again and restarts. Use it when an install is broken.
- **Show logs** opens the Logs panel with the output.

The preview says **Restarting your app…** until the app is back. If the VM itself misbehaves, **Reboot VM** in the Feega menu starts it again from the repository: what you saved stays, edits you did not save are lost.

## Keys of your site

A site that needs keys (a `.env` file next to your code) shows a dialog when the app cannot start without them. Drop the `.env` file on it, choose the file, type the keys in, ask a teammate with a link, or ask your agent. Secret keys, such as a Stripe secret key, are left out unless you add them. Keys are saved encrypted and never shown again.

When the site cannot start because a key is missing, the editor asks for it right there. Paste it, or choose your `.env` file, and the site starts. The key stays with the project and never goes in the chat.

To see, replace, remove or add a key later, open **Keys** in the **...** menu of the project card. Set and missing keys are listed, secret keys sit in a folded row, and **save and restart the site** is enabled only when something changed. Dropping a `.env` file there lists what it would replace before anything is written. Only owners and admins of the team see this page.

## Unsaved changes

Edits live in the browser tab until you download a patch or open a pull request. A new project that is not on GitHub yet is unsaved from the start, and its dialog offers **Save to GitHub** in place of **Open pull request**. While there are edits you have not saved that way, closing or reloading the tab asks for confirmation, and **Back to projects** and **Reboot VM** show a dialog with **Download patch**, **Open pull request** and **Leave anyway**. Right after a patch or a pull request nothing is asked.

## Share

- **Use with local agent**, in the Feega menu, gives a command for your computer: see [Use Feega Cloud with your local agent](/more/cloud-with-local-agent/).
- **Share** in the editor creates a Live link, not a Cloud link, and needs a Feega Cloud plan: see [Collaborate live](/editing/collaborate-live/).
- A client preview is a signed, expiring link to a static build, made from **Share** > **Client preview** > **Make client link**. It is part of Feega Cloud: without a plan the section is disabled and shows **Needs Feega Cloud**, a link to your team page. Links you already made keep working until they expire.
- It builds Vite apps, SvelteKit apps with any adapter and Next.js apps with `output: 'export'`. For SvelteKit, Feega builds inside the VM with `@sveltejs/adapter-static` and a single-page fallback, so your `package.json` and `svelte.config.js` stay as they are. Pages without a server still work. Server load functions, form actions and API routes cannot run in a static preview: the link comes with a notice listing which of them your app uses.

On a phone the editor switches to a phone layout, with the settings in a sheet. A phone does not keep the installed dependencies for the next open, so a repeat open installs again.

If the browser closes the tab because a project needs more memory than it gives, the next open says so and offers **open on your computer**, **share a Live link** and one **try again**.

## Teams

Open [oh.feega.app/app/team](https://oh.feega.app/app/team), or choose **Team** in the account menu.

- Feega Cloud lets a team collaborate: one price covers the whole team, with live links, real-time collaboration, comments and roles. Editors and viewers are included, and seats are unlimited.
- **Invite by email** with a role: **Viewer**, **Content editor**, **Developer** or **Admin**. See [Team roles](/more/team-roles/). The invite expires in 7 days. **Resend** sends it again with a new link, **Revoke** cancels it.
- **Invite link** lets anyone with the link join as a viewer. The link is shown once, when you create it. Create a new one or turn it off at any time.
- Owners and admins rename the team, change roles and remove members. Admins manage billing; only the owner can make someone else the owner. The GitHub connection belongs to the team: an admin connects it once and everyone in the team uses it, see [Team GitHub](/more/team-github/).
- Anyone except the owner can leave a team.

Inviting a second editor to a free team asks you to start a Feega Cloud plan first. If an invite link is expired, revoked or already used, the sign-in page says which, and the person asks the team for a new one.
