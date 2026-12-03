---
title: Feega Cloud
description: Open a GitHub repo in the browser and design it in the Feega editor, with nothing installed.
sidebar:
  order: 7
---

Feega Cloud runs your app and the Feega editor in a browser tab, at [oh.feega.app/app/cloud](https://oh.feega.app/app/cloud). Nothing is installed on your computer. It is invite-only for now: other accounts get a 404.

## Price

Free while your team has one editor. From the second editor on, the team subscribes for every editor, €15 per editor per month or €12 on the annual plan, and promotion codes work at checkout. Viewers are always free. Until a team with several editors subscribes, only its owner can use Feega Cloud, and the other editors see a screen asking the owner to subscribe. See [Collaborate live](/editing/collaborate-live/) for how this applies to sharing.

## Open a repo

1. Sign in to Feega, then sign in with GitHub, or continue without GitHub for public repos.
2. Choose **open repo**, pick the repository, then the branch.
3. The app starts in the browser and opens in the editor.

Vite, SvelteKit and Next.js apps run. Recent repos stay on the projects page.

## Share

- **Use with local agent** gives a command for your computer: see [Use Feega Cloud with your local agent](/more/cloud-with-local-agent/).
- A review link opens the branch, or the live room, in the editor on any device.
- A client preview is a signed, expiring link to a static build. It needs Vite, SvelteKit with `adapter-static`, or Next.js with `output: 'export'`.

On a phone the editor switches to a phone layout, with the settings in a sheet.

## Teams

Open [oh.feega.app/app/team](https://oh.feega.app/app/team), or choose **Team** in the account menu.

- One editor uses Feega Cloud for free. From the second editor the team pays for every editor, €15 a month each, or €12 on the annual plan. Viewers are free and unlimited.
- **Invite by email** with a role: **Viewer**, **Editor** or **Admin**. The invite expires in 7 days. **Resend** sends it again with a new link, **Revoke** cancels it.
- **Invite link** lets anyone with the link join as a viewer. The link is shown once, when you create it. Create a new one or turn it off at any time.
- Owners and admins rename the team, change roles and remove members. Only the owner can start the plan and make someone else the owner.
- Anyone except the owner can leave a team.

Inviting a second editor to a free team asks you to start the Team plan first. If an invite link is expired, revoked or already used, the sign-in page says which, and the person asks the team for a new one.
