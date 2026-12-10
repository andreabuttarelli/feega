---
title: Conductor
description: Add the Feega MCP server once in Conductor so every agent in every workspace can use it.
sidebar:
  order: 18
---

[Conductor](https://www.conductor.build) shares a remote MCP server across all its agents. Add
Feega once:

1. Go to **Settings**, then **MCP**.
2. Add a server with the URL `https://oh.feega.app/mcp`.
3. On its row in the MCP status list, choose the authentication action to sign in to Feega.
4. Refresh the status from the plug icon in the composer, or run `/mcp-status`.

Start a new session if one was already running. From the CLI, Codex takes the URL directly:

```bash
codex mcp add feega --url https://oh.feega.app/mcp
```

For the local server, Claude Code and Codex take the stdio command, see
[Connect your agent via MCP](/more/connect-your-agent-via-mcp/).

Docs: [Configure MCP servers](https://www.conductor.build/docs/guides/configure-mcp-servers).
