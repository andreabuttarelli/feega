---
title: GitHub Copilot
description: Install the Feega plugin in the Copilot CLI and VS Code agent plugins. It reads the same files as the Claude Code plugin.
sidebar:
  order: 13
---

GitHub Copilot reads Claude Code plugin layouts, so Feega has no separate Copilot manifest. The
plugin in `plugins/feega` bundles the Feega skill and the remote MCP server at
`https://oh.feega.app/mcp`.

## Copilot CLI

```bash
copilot plugin marketplace add andreabuttarelli/feega
copilot plugin install feega@feega
```

Or install straight from the folder, without the marketplace:

```bash
copilot plugin install andreabuttarelli/feega:plugins/feega
```

`copilot plugin update feega` updates it. Copilot installs the skill and starts the MCP server
the first time it is needed, with a browser sign-in to Feega.

## VS Code

VS Code agent plugins use the same marketplace: add `andreabuttarelli/feega` as a plugin
marketplace and install Feega from it. See the GitHub reference below.

Docs: [Plugin and marketplace reference](https://docs.github.com/en/copilot/reference/plugin-and-marketplace-reference)
and [CLI plugin reference](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-plugin-reference).
