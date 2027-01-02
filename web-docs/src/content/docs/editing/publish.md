---
title: Publish
description: Deploy your site to staging or production from the editor, with scripts your agent writes once for your own pipeline.
sidebar:
  order: 11
---

**Publish**, to the right of Share in the top bar, opens a panel with two tabs, **Staging** and **Production**. In the chat layout, **publish** is a row in the project pill menu, and the pill shows a dot while a deploy runs or fails. Each deploy uses the way your project already deploys: Vercel, Netlify, Cloudflare, a VPS over ssh, Docker, or anything else.

## The first time

Feega does not guess your pipeline. A tab with no script shows:

- **Ask your agent**: the agent inside Feega reads your project (package.json scripts, CI workflows, `vercel.json`, `netlify.toml`, `wrangler.toml`, `Dockerfile`, the README) and writes the script.
- **Copy for your external agent**: copies the same request for Claude Code, Codex or any other agent you run yourself.

| Tab | Script |
|---|---|
| Production | `.feega/deploy.sh` |
| Staging | `.feega/deploy-staging.sh` |

The scripts use the CLIs and logins already on your machine and never store secrets. Commit them with the project, so your team deploys the same way.

## Every next time

A tab with a script shows the live address, when it was last deployed and by whom, and how many commits came since. Click **Deploy**: it reads **Deploying…** while the script runs in the project folder. If it fails, Feega shows the last lines with **Ask your agent to fix it**. Deploys are recorded in `.feega/deploys.json`.

## From an agent, through MCP

| Tool | What it does |
|---|---|
| `feega_deploy get` | Reads the script of a target (`production` or `staging`), or null, with the guide to write one |
| `feega_deploy set` | Saves the script of a target. The agent does not run the deploy: the panel does |

Live link visitors never see Publish.
