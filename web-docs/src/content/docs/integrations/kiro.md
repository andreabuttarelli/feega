---
title: Kiro
description: Install Feega as a Kiro power from the GitHub repo to get the Feega skill and the Feega MCP server.
sidebar:
  order: 14
---

Feega is a [Kiro](https://kiro.dev) power: a `POWER.md` plus an `mcp.json` that points at the
remote MCP server `https://oh.feega.app/mcp`. They live in the `plugins/feega` folder of the repo.

## Install

1. Open the Powers panel.
2. Choose **Add Custom Power**, then **Import power from a repository URL**.
3. Paste:

```
https://github.com/andreabuttarelli/feega/tree/main/plugins/feega
```

4. Choose **Install**.

Kiro accepts a URL that points to a folder of the repository. The first use of the Feega tools
opens a browser to sign in to Feega.

Docs: [Create a power](https://kiro.dev/docs/powers/create/) and
[Install powers](https://kiro.dev/docs/powers/installation/).
