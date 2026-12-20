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

## Blocks

| Block | Shows | Settings |
|---|---|---|
| `metric` | One number, with a change against the period before | `source`, `agg`, `field`, `by`, `days` |
| `chart` | A line or bar chart | `source`, `x`, `y`, `chart` |
| `table` | Rows | `source`, `columns`, `sort`, `limit` |
| `list` | One line per row | `source`, `label`, `subtitle`, `limit` |
| `markdown` | Notes or a document | `text`, or `path` to a Markdown file |

Every block may have a `title`.

**metric.** `agg` is `count`, `sum`, `avg`, `min` or `max`. Every one but `count` needs a `field`. With `by` (a date column) and `days`, the number is the last `days` days and the change is against the `days` before, as a percentage.

**chart.** `x` and `y` are column names. `y` must be a number. `chart` is `line` (default) or `bar`.

**table and list.** `sort` is a column name, optionally followed by `asc` or `desc`. Without `columns`, a table shows every column of the first row.

## Where the data comes from

Each block but `markdown` names a `source`.

| Source | Reads |
|---|---|
| `{ "kind": "collection", "id": "posts" }` | The entries of a content collection of the project. A row is the front matter of an entry, plus its file name. |
| `{ "kind": "file", "path": "data/visits.csv", "format": "csv" }` | A JSON or CSV file inside your repository. `at` picks a list inside a JSON file, for example `data.items`. |

A path that leaves the repository is refused. A block that cannot load shows its reason and the rest of the view still draws.

Views that read a database or an API are the older kind, described in [Data views](/editing/data-views/). They are listed under Views too.

## The agent tools

The `feega_view` tool of the [Feega MCP](/more/connect-your-agent-via-mcp/) has five actions: `list`, `get`, `create`, `update` and `delete`. They check every view against the same rules as above and refuse a bad one with the reason, for example `blocks[1] needs x and y, the column names to draw`. They write files, so they work without the editor open.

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
- `views` sets the order in Data mode and `pages.order` the order in the pages list. Anything you leave out follows.
- An entry that does not follow these rules is ignored with the reason, and the rest still works. A pin whose target no longer exists is hidden.

The `feega_nav` tool has the actions `get`, `pin`, `unpin`, `move_pin`, `reorder_views`, `reorder_pages` and `group_pages`. A bad change is refused with the reason and the file stays as it was. Groups of pages are saved and validated, and the pages list follows their order. It does not draw group headings yet.
