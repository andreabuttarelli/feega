---
title: Zed
description: Add the Feega MCP server to Zed as a context server in settings.json.
sidebar:
  order: 16
---

Zed calls MCP servers context servers. Open the settings file with the **zed: open settings
file** action and add:

```json
{
  "context_servers": {
    "feega": {
      "url": "https://oh.feega.app/mcp"
    }
  }
}
```

With only a `url`, Zed signs in to Feega through the MCP OAuth flow in the browser. Or use
**Settings**, **AI**, **MCP Servers**, **Add Server**, **Add Remote Server**.

For the local server:

```json
{
  "context_servers": {
    "feega": {
      "command": "npx",
      "args": ["-y", "feega", "mcp"]
    }
  }
}
```

See [Connect your agent via MCP](/more/connect-your-agent-via-mcp/).

Docs: [Zed MCP](https://zed.dev/docs/ai/mcp).
