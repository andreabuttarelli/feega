---
title: Warp
description: Add the Feega MCP server to Warp with a project file or the MCP servers page.
sidebar:
  order: 15
---

[Warp](https://www.warp.dev) reads MCP servers from `.warp/.mcp.json` at the project root. Add
the Feega server there:

```json
{
  "mcpServers": {
    "feega": {
      "url": "https://oh.feega.app/mcp"
    }
  }
}
```

Warp detects project servers but does not start them: open **Settings**, then **Agents**, then
**MCP servers**, and turn Feega on. For every project, put the same JSON in `~/.warp/.mcp.json`.

Or paste the JSON in the app: **Settings**, **Agents**, **MCP servers**, **+ Add**. Warp opens a
browser to sign in to Feega when the server asks for it.

For the local server, use `"command": "npx"` and `"args": ["-y", "feega", "mcp"]`. See
[Connect your agent via MCP](/more/connect-your-agent-via-mcp/).

Docs: [Warp MCP](https://docs.warp.dev/agent-platform/capabilities/mcp).
