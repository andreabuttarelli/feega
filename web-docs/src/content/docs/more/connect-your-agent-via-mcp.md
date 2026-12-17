---
title: Connect your agent via MCP
description: Run npx feega mcp so Claude Code, Cursor or Codex can read the element you selected in Feega and the changes you made.
sidebar:
  order: 7
---

`npx feega mcp` serves Feega to your coding agent over MCP on stdio. The agent can ask for the element you selected, by file and line, instead of working from a description.

## Add it to your agent

Claude Code:

```bash
claude mcp add feega -- npx -y feega mcp
```

The [Claude Code plugin](/more/ai-agents/) bundles the remote [Feega connector](/more/use-feega-from-claude/) instead, not this local server. Run the command above if you want the local one too.

Cursor, in `.cursor/mcp.json` of the project (or `~/.cursor/mcp.json` for every project):

```json
{
  "mcpServers": {
    "feega": {
      "command": "npx",
      "args": ["-y", "feega", "mcp"]
    }
  }
}
```

Codex, in `~/.codex/config.toml`:

```toml
[mcp_servers.feega]
command = "npx"
args = ["-y", "feega", "mcp"]
```

Start the agent from your project folder: Feega picks the editor that has that project open.

## Use the remote server instead

Feega also runs a remote MCP server at `https://oh.feega.app/mcp`, with OAuth sign-in in the browser, so there is no token to paste. It lists your projects and edits their repos, and works from the Claude apps too. See [Use Feega from Claude](/more/use-feega-from-claude/).

Claude Code, one command:

```bash
claude mcp add --transport http feega https://oh.feega.app/mcp
```

Claude Code plugin:

```
/plugin marketplace add andreabuttarelli/feega
/plugin install feega@feega
```

Any other client that supports remote HTTP servers, with this config:

```json
{
  "mcpServers": {
    "feega": {
      "type": "http",
      "url": "https://oh.feega.app/mcp"
    }
  }
}
```

Or paste this into any agent and let it pick the right step:

```
set up feega — https://www.feega.app/llms.txt
```

## Local tools

They need no sign-in. Open Feega in the project first, with `npx feega` or the VS Code panel.

| Tool | Returns |
|---|---|
| `feega_selection` | The selected element: source file and line, selector, component and view. The same text as **Copy for agent**. |
| `feega_screenshot` | A screenshot of the tab you are looking at, as an image. Pass `selection` to crop it to the selected element. |
| `feega_context` | The block the Agents chat attaches: selection, page, preview width, breakpoint, theme, state and focused component. Answers even with nothing selected. |
| `feega_changes` | The visual edits made in this session: property, value, scope and the files each one touched. Pass `format: "prompt"` for one block of those edits: file and line, kind, and the value before and after. **Copy for agent** in Changes is that block plus the open comments. |
| `feega_edit_state` | Where your edits go: branch, destination, worktree and its base, pull request link, pending changes and files, action in progress, last error |
| `feega_edit_set_destination` | Send edits to `current-branch` or a separate `worktree` |
| `feega_session_apply` | Apply the session as one commit on your branch |
| `feega_session_discard` | Discard every change of the session. You confirm in the branch menu |
| `feega_edit_open_pr` | Push the worktree and open a pull request. You confirm in the branch menu |
| `feega_edit_merge` | Merge the worktree into its base branch. You confirm in the branch menu |
| `feega_edit_discard_worktree` | Delete the worktree and its edits. You confirm in the branch menu |
| `feega_review_link` | A link that opens the change in Feega Cloud on any device: the pushed branch, or the [live room](/more/cloud-with-local-agent/#send-a-review-link). Says the `git push` to run when the branch is not on GitHub. |
| `feega_session` | Where you edit: `local`, or `cloud` with the repo, branch, folder and people of a [Feega Cloud session](/more/cloud-with-local-agent/). |
| `feega_where` | Where you are right now: the mode (design, design-system, flows, cms, personas or changes) and what it has open: the page, the CMS collection and entry, the Flows frame and device, or the selected persona. Every Agents chat message already carries the same "Feega view" block. |
| `feega_editors` | The Feega editors running on this machine, with their project. |
| `feega_find_app_tools`, `feega_run_app_tool` | Search and run the tools of the apps your team connected in Connectors (Google Analytics, PostHog, Notion, Slack, Linear, Figma, GitHub and more). Needs sign-in to Feega. |
| `feega_team`, `feega_message_agent` | List the agents of the project and message one. Only inside an agent chat opened from Feega. See [Agent team](/more/agent-team/). |
| `feega_look`, `feega_check`, `feega_score`, `feega_compare`, `feega_design_brief` | See a page on desktop, tablet or phone, find its problems, score its design, compare a variant with the base and read the design tokens. See [Let your agent see the page](/more/agent-design-loop/). |
| `feega_unlinked_colors`, `feega_link_colors`, `feega_unlinked_text`, `feega_link_text`, `feega_detached_buttons` | List raw colours and hand-set text that skip an existing style, link them, and list buttons that skip the shared Button. The link tools go through the running editor, so they appear in its undo and Changes; with no editor running they write the files directly and say so. See [Design system](/editing/design-system/). |

`feega_selection`, `feega_screenshot`, `feega_context`, `feega_changes`, `feega_where` and `feega_session` take an optional `project` folder to ask another editor. With several editors on one project, the one used last answers. When none is running, the tool says to open Feega in the project first, and names the projects that have it open.

Feega listens on `127.0.0.1` only. Each editor writes its port and a random token to `~/.feega/editors`, readable by your user only, and requests without the token are refused.

## Cloud tools

`feega_share`, `feega_snapshot`, `feega_comments`, `feega_review`, `feega_resolve` and `feega_stop` share the running editor as a live link, read the comments left on it and read the review. Live share is part of Feega Cloud: every editor who shares needs a seat, and viewers are free. `feega_share` takes `visibility: 'org'` to share with collaborators only, which needs a team subscription too. Signed out, they say to run `npx feega` and sign in, or to set `FEEGA_API_KEY`. Without a seat, they say Live share is part of Feega Cloud and point to the billing page.

## Review rounds

A shared session is reviewed in rounds. In the Comments tab of the left bar, write what changed and choose Publish new round: the round records the edits listed in the Changes list (the Changes button in the top bar). Each round starts awaiting review.

Reviewers open the session link after it ends. For each round they choose Approve or Request changes, with an optional note. The status of the session follows its latest round: changes requested if any reviewer asked for changes, approved if at least one approved and none asked, awaiting review otherwise. The host cannot decide on their own round.

The Comments tab is the last one in the left bar, after Layers, Pages, Components and Tokens. A badge on it counts the comments and replies you have not seen yet; it clears when you open the tab. The tab shows the status of the latest round and who decided. `feega_review` gives your agent the same: the status, the round, each verdict with its note and the comments still unresolved, so it can act on the feedback and then call `feega_resolve`. Review rounds follow the same plan rules as sharing.
