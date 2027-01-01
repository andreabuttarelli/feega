---
title: Account
description: Signing in to Feega is optional.
sidebar:
  order: 2
---

Everything works without an account. Sign in to unlock sync across devices, live share and Feega Cloud.

Sign in from the Feega logo menu in the editor: **Sign in to Feega** opens your browser. You can cancel while it waits. **Sign out** clears the session.

In the chat layout of the desktop app, the account button at the bottom of the rail does the same, with a project open or not: **sign in**, then **open the page again** or **cancel** while it waits, and **sign out**.

From a terminal, run `npx feega sign-in`. Your browser opens, you approve, and the browser hands the sign-in back to your computer by opening a one-time link on `127.0.0.1`: no browser setting is needed. The page that opens then says you can close the tab.

If the browser does not reach your computer within 90 seconds, or you run `npx feega sign-in --device`, the terminal prints a short code and a link instead. Open the link on any device, sign in, and approve the code; the terminal signs in once you do.

The session is stored on your machine in `~/.config/feega/session.json`, readable only by you. The desktop app, the editor, the VS Code extension and `npx feega` use that file, so signing in or out on any of them shows up on the others immediately.

## Two quick questions

The editor asks everyone, signed in or not, in the chat with your first agent, after the setup or after your first edit. **What do you do?** (Developer, Designer, Marketing, Product, Founder or Other) and **Where do you work?** (Freelance, Agency, Startup, Company or Personal project) take one tap each. For an agency or a company a third tap asks the team size. An optional last question asks how you found Feega. The answers decide where you start: freelancers and agencies are pointed to [Invite a client](/more/invite-client/) and Feega Studio, everyone else to the editor basics.

Skip is always there. If you skip, Feega asks once more after a week and never again. Answers are saved on your machine in `~/.feega/profile.json`. When you sign in they are sent to your account, unless the account already has answers: those are never overwritten.

With telemetry on, the answers are also sent as anonymous usage events, tied to the install and never to a name or an email. `FEEGA_TELEMETRY=0` or `DO_NOT_TRACK=1` turns that off and the answers stay local. See [Telemetry](/integrations/telemetry/).

## Invite your team

After sign-in, the editor tour offers to invite up to five people by email. Invitees join as Developers. If you are a freelancer or an agency you can invite them as Content editors instead. It can be skipped. Signing in stays optional.

## Your name and picture

Open `oh.feega.app/app/settings/profile` to set your **first name** and **last name** and to upload a **photo**.

- **Name:** your first and last name are shown wherever you appear. Without them Feega shows the name from your sign-in provider, then the part of your email before the `@`.
- **Photo:** a PNG, JPG or WebP image. Feega crops it to a square in your browser before uploading, and the file is capped at 512 KB. **Remove** goes back to the picture from Google or GitHub, and to your initial if there is none.
- **Where it shows:** the account menu and team list on the web, the circles next to **Share** and the **Who is here** list in the editor, Feega Cloud sessions, and the people listed on a project.

A guest who opens a live link sees and is seen with the same name and picture. The link marks people outside your team as guests.

## Teams

While you are signed in, the Feega logo menu shows your current team. Choose another team there to switch. **Manage team** opens the team page at `oh.feega.app/app/team` in your browser, where you invite people, set roles and see the plan.

In the desktop app, the home screen has the same team switcher as the web dashboard, next to **new project**. Open it to switch team or create a new one. Below your projects, the team panel lists members with their roles. Owners and admins can invite people by email, change roles, remove members, and resend or revoke pending invites. To join a team you were invited to, paste the link from the invite email into **join team**. **Manage in browser** opens the full team page. Signed out, the home still shows your local projects and a **sign in** button where the team panel would be.

The team you pick is saved on your account, the same as the team switcher on the web. It decides which team sees your projects and whose plan a shared link uses, in every editor you are signed in to. With one team, the menu shows its name and **Manage team**. Signed out, there is no team section.

## GitHub

Connect GitHub once to your Feega account and it holds on every surface: Feega Cloud in the browser, the desktop app, the editor and the remote MCP. Cloud no longer asks you to connect GitHub in each browser or session.

Open **Connect GitHub** in the Feega logo menu, or **Settings** in the desktop app, under **GitHub**. Both open `oh.feega.app/app/settings/github` in your browser. There you connect with GitHub, install the Feega GitHub App on the accounts and repos Feega may reach, and see who you are connected as. Once connected, the menu reads **GitHub: connected as @you**.

- **Manage repos on GitHub** opens the App installation on GitHub, where you add or remove repos.
- **Refresh from GitHub** reads your installations again, for example after you install the App on another account.
- **Disconnect** forgets the connection on every surface. The App stays installed on GitHub until you remove it there.

Feega stores your GitHub user, the installations you can reach and the sign-in token, which is encrypted. The remote MCP `edit_file` commits only to repos on installations your account is connected to. If you have not connected, it answers with a link to the settings page.

## Projects across devices

While you are signed in, the editor tells your team which project you have open, so everyone sees one entry per project, whoever opened it and wherever.

- **What is sent:** the project name, its framework, the GitHub repository (`owner/name`) and the branch, and your computer's name, for example "Andreas MacBook Pro". The folder path never leaves your computer.
- **Who sees it:** the members of your team. Projects with a GitHub repository are matched by repository, so the same project opened on two computers is one entry. A project without a repository belongs to the person who opened it, and the team sees it by its name.
- **Presence:** every minute the editor reports that you are working on the project, on a computer or in the browser. A person counts as working if the last report is under three minutes old. The last time someone saved an edit to the source is kept too.
- **Links:** a link you share from a project is listed under that project.

Signed out, nothing is reported. A failed report never interrupts editing. This works the same in the VS Code extension, `npx feega`, the desktop app and the browser editor.

If Cloud holds newer work for the project that is not on GitHub yet, the editor on your computer shows a quiet notice with **Open in Cloud** and **Dismiss**. It checks when you open the project and when you send the first message of a new chat, without blocking the message. Dismissing keeps it hidden until newer work appears in Cloud.
