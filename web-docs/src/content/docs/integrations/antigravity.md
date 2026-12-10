---
title: Google Antigravity
description: Install the Feega plugin in the Antigravity CLI (agy) or the Antigravity IDE for the Feega skill and MCP server.
sidebar:
  order: 12
---

One plugin covers the Antigravity CLI (`agy`) and the Antigravity IDE. It bundles the Feega skill
and the remote MCP server at `https://oh.feega.app/mcp`. The manifest is
[`plugins/feega/.antigravity-plugin/plugin.json`](https://github.com/andreabuttarelli/feega/blob/main/plugins/feega/.antigravity-plugin/plugin.json),
the MCP config is `mcp_config.json` beside it.

## Antigravity CLI

Clone the repo and install the plugin folder:

```bash
git clone https://github.com/andreabuttarelli/feega
agy plugin install ./feega/plugins/feega
agy plugin list
```

Check a folder before installing with `agy plugin validate ./feega/plugins/feega`. The warning
about `.mcp.json` is expected: the folder is shared with other tools.

Inside a session, `/plugin install <local-path>` does the same.

## Antigravity IDE

Copy the `plugins/feega` folder to `.agents/plugins/` in a project, or to
`~/.gemini/config/plugins/` for every project.

## Sign in

The first use of the Feega tools opens a browser to sign in to Feega. The server key is exposed to
the agent as `feega_feega`.

Docs: [Build Antigravity plugins](https://antigravity.google/docs/build-plugins) and
[Plugins](https://antigravity.google/docs/plugins).
