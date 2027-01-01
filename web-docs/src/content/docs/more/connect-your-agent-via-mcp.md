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

Related tools are one tool with an `action`, like `feega_git` with `action: "status"`. Each takes its own fields, and the tool schema lists which ones an action needs.

| Tool | Returns |
|---|---|
| `feega_context` | `selection`: the selected element, with source file and line, selector, component and view, the same text as **Copy for agent**. `context`: the block the Agents chat attaches (selection, page, preview width, breakpoint, theme, state, focused component), even with nothing selected. `where`: the mode (design, flows, boards, design-system, cms or changes) and what it has open, the same as the "Feega view" block of every Agents chat message. |
| `feega_screenshot` | `screenshot`: the tab you are looking at, as an image; pass `selection` to crop it to the selected element, or `canvas` (`flows` or `page`) for the Flows map or the device frames of the open page, with `focus` to frame a route, a flow id or a device such as `/about::phone`. The canvas shot is drawn off screen from the cards the canvas already holds, so your camera and view never move. `look`: a page on desktop, tablet or phone with an outline of its elements. See [Let your agent see the page](/more/agent-design-loop/). |
| `feega_changes` | The visual edits made in this session: property, value, scope and the files each one touched. Pass `format: "prompt"` for one block of those edits: file and line, kind, and the value before and after. **Copy for agent** in Changes is that block plus the open comments. |
| `feega_flow_save` | Create or update a Flow. Give it a name, the start route and the steps (route, kind, label). Feega replays the flow in the running app and takes the picture of every step, and returns once each step has its picture. A step it cannot capture fails the call and names the step to fix. Agents create flows with this tool, not by writing `.feega/flows` files. |
| `feega_view` | Views for the [Data mode](/editing/data-mode/): dashboards of numbers, charts, tables, lists and notes drawn from the collections and files of the project, or live from connected apps, https APIs and MCP servers, with buttons, forms and row actions that you confirm in the editor. `list`, `get`, `create`, `update` and `delete` write `.feega/views/<id>.json`, so no editor is needed. A view with a bad spec is refused with the reason. A view with `"kind": "page"` is a [page](/editing/data-mode/#pages): `update` leaves a proposal for you to accept instead of changing it. |
| `feega_nav` | The navigation file `.feega/nav.json`: `pin` and `unpin` views, tables and pages in the sidebar, `move_pin`, `reorder_views`, `reorder_pages`, `group_pages`, and `get` to read it. See [Data mode](/editing/data-mode/#pin-views-to-the-sidebar). |
| `feega_edit` | Where your edits go. `state`: branch, destination, worktree and its base, pull request link, pending changes and files, action in progress, last error. `set_destination`: send edits to `current-branch` or a separate `worktree`. `open_pr`, `merge` and `discard_worktree` act on the worktree and you confirm in the branch menu. |
| `feega_session` | `session`: where you edit, `local` or `cloud` with the repo, branch, folder and people of a [Feega Cloud session](/more/cloud-with-local-agent/). `apply`: apply the session as one commit on your branch. `discard`: discard every change of the session, you confirm in the branch menu. |
| `feega_review` | `link`: a link that opens the change in Feega Cloud on any device, the pushed branch or the [live room](/more/cloud-with-local-agent/#send-a-review-link), with the `git push` to run when the branch is not on GitHub. The other actions are under Cloud tools. |
| `feega_git` | `status`, `branches`, `commits`, `worktrees`, `branch_create`, `switch`, `checkout_commit`, `worktree_open`, `sync`, `update` and `pr`. See [Branches and worktrees](/editing/branches-and-worktrees/). |
| `feega_other_projects` | Inside a Feega agent chat: look into your other projects on this computer, read only. Without `project` it lists their names. `path` reads a file and `search` finds text. You are asked the first time a chat looks into a project. Secret files are never read, and it is closed while the project is shared. |
| `feega_worktree` | Inside a Feega agent chat: open a worktree of another project, a sibling repo or one from `feega_other_projects`, for this run and get its folder, with `project` (path, name or root). The same project returns the same folder. |
| `feega_delegate` | Inside a Feega agent chat: start a long or independent subtask as a background agent and return at once with its id. `task` is the whole task (leave it out to list the installed providers with their models and reasoning levels), `provider`, `model` and `effort` pick what the helper runs on, `title` names the run, `isolation` is `worktree` (default) or `project`. The result arrives in your chat as a message when the run finishes. A delegated run cannot delegate again. |
| `feega_team` | `agents`: the agents of the project. `editors`: the Feega editors running on this machine, with their project. `message`: message an agent of the project, only inside an agent chat opened from Feega. See [Agent team](/more/agent-team/). |
| `feega_app_tools` | `find` and `run` the tools of the apps your team connected in Connectors (Google Analytics, PostHog, Notion, Slack, Linear, Figma, GitHub and more). Needs sign-in to Feega. |
| `feega_prototype` | Start and draw a prototype board of live directions side by side (`start`, `add`, `write`, `ready`, `broken`, `list`). Page directions run as page variants and become proposals when marked `ready`; frame directions draw fixed-size graphic frames. Nothing changes the project until the user brings a direction in. |
| `feega_check`, `feega_design` | `feega_check` finds the problems of a page (`check`), scores its design (`score`) and compares a variant with the base (`compare`). `feega_design` reads the design tokens (`brief`). |
| `feega_props` | `controls` lists the props of a component that can be set, with their kind, options, range and defaults. `set` sets or resets props on one instance in the page source, checked against those controls, and writes nothing when a value is invalid. See [Property controls](/editing/property-controls/). |
| `feega_tokens` | `unlinked_sizes` and `link_sizes` find and link spacing, radius, height and shadow written by hand. `unlinked_colors`, `unlinked_text` and `detached_buttons` list raw colours, hand-set text and buttons that skip an existing style. `link_colors` and `link_text` link them through the running editor, so they appear in its undo and Changes; with no editor running they write the files directly and say so. See [Design system](/editing/design-system/). |
| `feega_never_suggest` | Save something the user told the agent, in any language, never to suggest again into `.feega/never-again.json`. Every Feega agent turn and wakeup receives the saved list as standing instructions. |

Tools and actions named in the old one-tool-per-action form, like `feega_git status`, keep working for one more release.

Every local tool takes an optional `project` folder to ask another editor. With several editors on one project, the one used last answers. When none is running, the tool says to open Feega in the project first, and names the projects that have it open.

Feega listens on `127.0.0.1` only. Each editor writes its port and a random token to `~/.feega/editors`, readable by your user only, and requests without the token are refused.

## Cloud tools

`feega_session share`, `feega_session` (`snapshot`, `stop`) and `feega_review` (`review`, `comments`, `resolve`) share the running editor as a live link, read the comments left on it and read the review. Live share comes with every Feega Cloud plan, with unlimited seats, content editors and viewers included. `feega_session share` takes `visibility: 'org'` to share with collaborators only, which needs a Feega Cloud plan too. Signed out, they say to run `npx feega` and sign in, or to set `FEEGA_API_KEY`. Without a Feega Cloud plan, they say Live share is part of Feega Cloud and point to the billing page.

## Review rounds

A shared session is reviewed in rounds. In the Comments tab of the left bar, write what changed and choose Publish new round: the round records the edits listed in the Changes list (the Changes tab of the right bar). Each round starts awaiting review.

Reviewers open the session link after it ends. For each round they choose Approve or Request changes, with an optional note. The status of the session follows its latest round: changes requested if any reviewer asked for changes, approved if at least one approved and none asked, awaiting review otherwise. The host cannot decide on their own round.

The Comments tab is the last one in the left bar, after Layers, Pages, Components and Tokens. A badge on it counts the comments and replies you have not seen yet; it clears when you open the tab. The tab shows the status of the latest round and who decided. `feega_review` gives your agent the same: the status, the round, each verdict with its note and the comments still unresolved, so it can act on the feedback and then call `feega_review` with `resolve`. Review rounds follow the same plan rules as sharing.
