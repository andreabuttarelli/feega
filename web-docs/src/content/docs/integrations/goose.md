---
title: Goose
description: Add the Feega MCP server to Goose with one deeplink.
sidebar:
  order: 17
---

Open this link on a machine with [Goose](https://goose-docs.ai) installed:

```
goose://extension?url=https%3A%2F%2Foh.feega.app%2Fmcp&type=streamable_http&id=feega&name=Feega&description=Design%20in%20your%20codebase&timeout=300
```

Goose asks you to confirm the extension. Without the link: in the desktop app open
**Extensions**, **Add custom extension**, choose Streamable HTTP and paste
`https://oh.feega.app/mcp`. In the CLI run `goose configure`, **Add Extension**, **Remote
Extension (Streamable HTTP)**.

For the local server, the deeplink is
`goose://extension?cmd=npx&arg=-y&arg=feega&arg=mcp&id=feega&name=Feega&description=Design%20in%20your%20codebase&timeout=300`.
See [Connect your agent via MCP](/more/connect-your-agent-via-mcp/).

Docs: [Using extensions](https://goose-docs.ai/docs/getting-started/using-extensions).
