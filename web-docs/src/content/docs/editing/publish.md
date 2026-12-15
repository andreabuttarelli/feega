---
title: Publish
description: Deploy your site from the editor with one click, set up once by your agent for your own pipeline.
sidebar:
  order: 11
---

**Publish**, to the right of Share in the top bar, deploys your site to production the way your project already deploys: Vercel, Netlify, Cloudflare, a VPS over ssh, Docker, or anything else.

## The first time

Feega does not guess your pipeline. The first click opens **Set up Publish once**:

- **Ask your agent**: the agent inside Feega reads your project (package.json scripts, CI workflows, `vercel.json`, `netlify.toml`, `wrangler.toml`, `Dockerfile`, the README) and writes `.feega/deploy.sh`.
- **Copy for your external agent**: copies the same request for Claude Code, Codex or any other agent you run yourself.

The script uses the CLIs and logins already on your machine and never stores secrets. Commit it with the rest of the project, so your team publishes the same way.

## Every next time

Click **Publish**. The button shows **Publishing…** while `.feega/deploy.sh` runs in the project folder, then the live address the script printed last. If the deploy fails, Feega shows its last lines with **Ask your agent to fix it**.

## From an agent, through MCP

| Tool | What it does |
|---|---|
| `feega_deploy_get` | Reads `.feega/deploy.sh`, or null, with the guide to write one |
| `feega_deploy_set` | Saves `.feega/deploy.sh`. The agent does not run the deploy: Publish does |

Live link visitors never see Publish.
