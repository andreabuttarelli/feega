---
title: Cursor plugin
description: Give Cursor the Feega skill and the Feega MCP server with one plugin, or add the MCP server by hand.
sidebar:
  order: 10
---

The Feega plugin bundles the Feega skill and the remote MCP server at `https://oh.feega.app/mcp`
for [Cursor](https://cursor.com). Its manifest is
[`plugins/feega/.cursor-plugin/plugin.json`](https://github.com/andreabuttarelli/feega/blob/main/plugins/feega/.cursor-plugin/plugin.json),
and the repo has a Cursor marketplace at `.cursor-plugin/marketplace.json`.

## Add it to a team marketplace

On a Teams or Enterprise plan, an admin imports the repo:

1. Go to **Dashboard**, then **Plugins & MCPs**.
2. In **Team marketplaces**, choose **New marketplace**, then **Import from a repository**.
3. Paste `https://github.com/andreabuttarelli/feega`.

Members then open **Customize** in the sidebar, find Feega and choose **Install**.

## Add only the MCP server

Without the plugin, put this in `.cursor/mcp.json` of the project, or in `~/.cursor/mcp.json` for
every project:

```json
{
  "mcpServers": {
    "feega": {
      "url": "https://oh.feega.app/mcp"
    }
  }
}
```

Cursor opens a browser to sign in to Feega the first time. For the local server, which reads your
selection without signing in, see [Connect your agent via MCP](/more/connect-your-agent-via-mcp/).

Docs: [Cursor plugins reference](https://cursor.com/docs/reference/plugins).
