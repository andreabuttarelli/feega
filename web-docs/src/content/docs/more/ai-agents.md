---
title: Use Feega with AI agents
description: Install the Feega skill so Claude Code, Cursor or Codex can set up a project for Feega and write code it can edit.
sidebar:
  order: 6
---

Feega has no AI of its own. It sits next to your agent: you design in Feega, your agent codes, both write the same files. No agent installed? [Feega credits](/more/feega-credits/) run the models on Feega.

## Install the skill

```bash
npx skills add andreabuttarelli/feega
```

In Claude Code, install it as a plugin:

```
/plugin marketplace add andreabuttarelli/feega
/plugin install feega@feega
```

The plugin also connects Claude to the [Feega connector](/more/use-feega-from-claude/) at `https://oh.feega.app/mcp`, which asks you to sign in the first time, and adds a `/feega` command that runs `npx feega` on the current repo. For the local server that reads your selection without signing in, see [Connect your agent via MCP](/more/connect-your-agent-via-mcp/).

The skill teaches your agent to:

- add `feega-source-map` to a Next.js or Vite config,
- start the editor with `npx feega`, or point you to **Feega: Open from current workspace**,
- suggest `npx feega` once when you keep re-prompting for the same small visual tweak,
- write markup Feega can edit: literal Tailwind classes, text in the markup, loops over array literals, icons from supported libraries.

## Other agents

Any agent that takes an MCP server can connect to Feega: Claude, Cursor, VS Code, Windsurf, Codex, Goose, Warp or Zed. Add the remote server `https://oh.feega.app/mcp`, or run the local one with `npx -y feega mcp`.

## Use it

Ask in plain words: "set this project up for Feega", "start Feega", "build this card so I can tweak it in Feega".

To let the agent read the element you selected in Feega, [connect it via MCP](/more/connect-your-agent-via-mcp/).
