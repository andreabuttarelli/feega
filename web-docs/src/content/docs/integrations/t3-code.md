---
title: T3 Code
description: Add the Feega MCP server to T3 Code, in the remote form with sign-in or as the local server started with npx.
sidebar:
  order: 9
---

[T3 Code](https://github.com/pingdotgg/t3code) adds MCP servers to the agent sessions of an
environment. Add Feega in Settings, Tools, or in `~/.t3/userdata/settings.json`. T3 Code reads the
file as soon as it is saved, and agent sessions get the change when they next start.

## Remote server

```json
{
  "mcpServers": {
    "feega": { "url": "https://oh.feega.app/mcp" }
  }
}
```

The first agent session that uses it shows a **Sign in** button. It lists your projects and edits
their repos. See [Use Feega from Claude](/more/use-feega-from-claude/).

## Local server

```json
{
  "mcpServers": {
    "feega": { "command": "npx", "args": ["-y", "feega", "mcp"] }
  }
}
```

It needs no sign-in. Open Feega in the project first, with `npx feega` or the VS Code panel. The
agent can then read the element you selected. See
[Connect your agent via MCP](/more/connect-your-agent-via-mcp/).

## Skill

```bash
npx skills add andreabuttarelli/feega
```

See [Use Feega with AI agents](/more/ai-agents/).
