---
title: Data mode
description: See the tables of your project and the dashboards your agent makes of them, full screen, with no page preview.
sidebar:
  order: 16
---

Data is the database icon in the left rail. It takes the whole editor: no page preview and no list of pages. On the left sit two lists. **Tables** are the content collections of your project, such as your posts. **Views** are the dashboards your agent made. The one you pick fills the main area.

Pick a table to read and edit its entries, like in [Markdown collections](/editing/markdown-collections/). Pick a view to see numbers, charts, tables, lists and notes drawn from your own data. Search narrows both lists.

With nothing to show yet, Data says so in one line and suggests asking your agent for a dashboard of your signups, your posts or your traffic.

## Ask your agent for a view

Say what you want to see: "make a dashboard of my posts per month" or "a view of the visits in `data/visits.csv`". The agent writes the view with its `feega_view` tool. It shows in Data as soon as the file is saved, and updates when the file or its data changes.

## Where a view lives

A view is one JSON file in `.feega/views/`, named after it, for example `.feega/views/launch.json`. It is part of your repository, so you can review and commit it. A view holds no code and no secrets: it only says what to show and where the data comes from.

```json
{
  "title": "Launch",
  "blocks": [
    { "kind": "metric", "title": "Posts", "source": { "kind": "collection", "id": "posts" }, "agg": "count" },
    { "kind": "metric", "title": "Views, last 7 days", "source": { "kind": "file", "path": "data/visits.csv", "format": "csv" }, "agg": "sum", "field": "visits", "by": "day", "days": 7 },
    { "kind": "chart", "source": { "kind": "file", "path": "data/visits.csv", "format": "csv" }, "x": "day", "y": "visits", "chart": "bar" },
    { "kind": "table", "title": "Latest posts", "source": { "kind": "collection", "id": "posts" }, "columns": ["title", "date"], "sort": "date desc", "limit": 5 },
    { "kind": "markdown", "text": "Ship the changelog on Friday." }
  ]
}
```

A view has a `title`, an optional `description` and its `blocks`, shown in order.

## Layout, sections and controls

Blocks sit on a grid of 12 columns. `span` (1 to 12) sets how many columns a block takes, with a default for each kind: 3 for a number, 4 for a donut, 6 for a funnel, a top list or a list, 12 for the rest. `section` starts a titled section: a heading is drawn when the section changes from the block before. On a narrow window the blocks stack.

`controls` adds a bar the viewer uses, and every block with a `by` (the date column) follows it.

```json
"controls": { "ranges": ["7d", "30d", "90d", "custom"], "range": "30d", "compare": true, "filters": ["channel", "device"] }
```

- **Date range.** `7d`, `30d`, `90d` or `custom` (two dates). `range` is the one selected at first.
- **Compare.** When `compare` is on, a switch shows the change against the same number of days before: numbers show their change, time charts add a dashed `Previous` line, breakdowns and top lists add a change.
- **Filters.** One drop-down per listed column, filled with the values found in the data. A block whose rows have no such column is left as it is.

A block can also carry `where`, for example `{ "event": "signup" }`, to keep only the rows with that value.

## Blocks

| Block | Shows | Settings |
|---|---|---|
| `metric` | One number, with a sparkline and, when compared, its change | `source`, `agg`, `field`, `by`, `days` |
| `chart` | A line, area, bar, stacked or grouped chart, with several series | `source`, `chart`, `by`, `interval`, `agg`, `field`, `group`, or `x` with `y` or `series` |
| `funnel` | The rows at each step, with the conversion from the step before | `source`, `stage`, `steps`, `by` |
| `breakdown` | A table grouped by a column with several metrics, sortable by a click on a header | `source`, `group`, `metrics`, `by`, `sort`, `limit` |
| `cohort` | A retention grid, each period as a share of the first | `source`, `cohort`, `period`, `value` |
| `top` | The biggest values of a column, with bars | `source`, `group`, `agg`, `field`, `by`, `limit` |
| `donut` | The share of each value of a column | same as `top` |
| `table` | Rows, sortable by a click on a header | `source`, `columns`, `sort`, `limit`, `by` |
| `list` | One line per row | `source`, `label`, `subtitle`, `limit` |
| `markdown` | Notes or a document | `text`, or `path` to a Markdown file |

Every block may have `title`, `span` and `section`, and every block but `markdown` may have `where`.

**metric.** `agg` is `count`, `sum`, `avg`, `min` or `max`. Every one but `count` needs a `field`. With `by` the number follows the date range and draws a sparkline, one point per day. `days` fixes a window instead (the last `days` days against the `days` before) and always shows the change, whatever the viewer picks.

**chart.** Over time, give `by` (date column), `interval` (`day`, `week` or `month`, default `day`), `agg` and `field`. `group` makes one series per value of a column, up to six. For plain columns give `x` and `y`, or `x` and `series` (a list of columns). `chart` is `line` (default), `area`, `bar`, `stacked` or `grouped`. Colours are blue, then orange, then lighter tints of both.

**funnel.** `stage` is a column and `steps` a list of its values, in order. Each step counts the rows with that value.

**breakdown.** `metrics` is a list of `{ "agg", "field", "label" }`. Without it, the breakdown counts. `sort` is a column name of the result, such as `Revenue desc`.

**cohort.** The rows hold the cohort name, the period number and a value. The first period is 100% and the others are shown against it.

**table and list.** `sort` is a column name, optionally followed by `asc` or `desc`. Without `columns`, a table shows every column of the first row.

## Where the data comes from

Each block but `markdown` names a `source`. A source is read once per view, even when many blocks use it.

| Source | Reads |
|---|---|
| `{ "kind": "collection", "id": "posts" }` | The entries of a content collection of the project. A row is the front matter of an entry, plus its file name. |
| `{ "kind": "file", "path": "data/visits.csv", "format": "csv" }` | A JSON or CSV file inside your repository. `at` picks a list inside a JSON file, for example `data.items`. |
| `{ "kind": "flows" }` | One row per step of the [Flows](/editing/flows-and-review/) of the project: `flow`, `slug`, `start`, `audience`, `step`, `kind`, `label`, `url`. |
| `{ "kind": "checks" }` | One row per finding the agent made while walking a flow: `flow`, `slug`, `step`, `kind`, `message`, `suggestion`, `route`. |
| `{ "kind": "analytics", "provider": "posthog", "report": "events" }` | Rows from an analytics tool: `posthog`, `plausible` or `ga4`. Not available yet: the block says the tool is not connected. |

A path that leaves the repository is refused. A block that cannot load shows its reason and the rest of the view still draws.

Views that read a database or an API are the older kind, described in [Data views](/editing/data-views/). They are listed under Views too.

## The agent tools

The `feega_view` tool of the [Feega MCP](/more/connect-your-agent-via-mcp/) has five actions: `list`, `get`, `create`, `update` and `delete`. They check every view against the same rules as above and refuse a bad one with the reason, for example `blocks[1] needs x and y, the column names to draw`. They write files, so they work without the editor open. The same rules check a full dashboard: a funnel with one step, or a default range that the controls do not offer, is refused with the reason.

## Pin views to the sidebar

`.feega/nav.json` is the navigation of the editor. It holds pinned entries, the order of the views and the order of the pages.

```json
{
  "pins": [{ "target": { "kind": "view", "id": "launch" }, "label": "Launch week", "icon": "chart" }],
  "views": ["launch", "signups"],
  "pages": { "order": ["/", "/pricing"], "groups": [{ "title": "Marketing", "routes": ["/pricing"] }] }
}
```

- A pin points at a `view`, a `table` or a `page` (a route that starts with a slash), with a `label` and one `icon` of `chart`, `table`, `dashboard`, `page`, `users`, `money`, `mail`, `star`, `bug` or `globe`.
- A pin shows as its own icon under the modes. Click it to open that view, table or page.
- Drag a pin onto another to reorder. Right click a pin to unpin it. Both write the same file.
- Drag a view in the Data list onto another to reorder the views. It writes `views`.
- `views` sets the order in Data mode and `pages.order` the order in the pages list. Anything you leave out follows.
- An entry that does not follow these rules is ignored with the reason, and the rest still works. A pin whose target no longer exists is hidden.

The `feega_nav` tool has the actions `get`, `pin`, `unpin`, `move_pin`, `reorder_views`, `reorder_pages` and `group_pages`. A bad change is refused with the reason and the file stays as it was. The pages list shows pages in no group first, then each group under its title, each in its order.
