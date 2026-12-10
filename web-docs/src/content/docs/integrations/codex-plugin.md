---
title: Codex plugin
description: Install the Feega plugin in the Codex CLI to get the Feega skill and the Feega MCP server.
sidebar:
  order: 11
---

The Feega plugin bundles the Feega skill and the remote MCP server at `https://oh.feega.app/mcp`
for [Codex](https://developers.openai.com/codex). The repo is its marketplace, through
`.agents/plugins/marketplace.json`.

## Install

```bash
codex plugin marketplace add andreabuttarelli/feega
codex plugin add feega@feega
```

Codex then lists Feega as installed and enabled: `codex plugin list`. The first use of the MCP
server opens a browser to sign in to Feega.

Update later with `codex plugin marketplace upgrade`, remove with `codex plugin remove feega@feega`.

## Add only the MCP server

```toml
[mcp_servers.feega]
url = "https://oh.feega.app/mcp"
```

in `~/.codex/config.toml`. For the local server, see
[Connect your agent via MCP](/more/connect-your-agent-via-mcp/).

Docs: [Build Codex plugins](https://developers.openai.com/codex/plugins/build/).
