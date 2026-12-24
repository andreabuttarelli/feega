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
| `{ "kind": "markdown", "glob": "content/posts/*.md" }` | Markdown files in one folder. A row is the file name as `slug`, plus each front matter key. `"body": true` adds the text as a `body` column. See [Markdown files](#markdown-files). |
| `{ "kind": "flows" }` | One row per step of the [Flows](/editing/flows-and-review/) of the project: `flow`, `slug`, `start`, `audience`, `step`, `kind`, `label`, `url`. |
| `{ "kind": "checks" }` | One row per finding the agent made while walking a flow: `flow`, `slug`, `step`, `kind`, `message`, `suggestion`, `route`. |
| `{ "kind": "analytics", "provider": "posthog", "report": "POSTHOG_RUN_QUERY" }` | Rows from an analytics tool: `posthog`, `plausible` or `ga4`. `report` is the slug of a Composio tool, read through the apps your team connected. |
| `{ "kind": "composio", "tool": "STRIPE_LIST_CHARGES", "args": {}, "rows": "$.data[*]" }` | Calls a tool of an app your team connected in Feega, such as Stripe, PostHog, HubSpot or Sheets. Needs sign-in to Feega. |
| `{ "kind": "http", "url": "https://api.example.com/items", "rows": "$.items[*]", "secrets": { "authorization": { "secret": "API_KEY", "prefix": "Bearer " } } }` | A GET request to an https address. Local and private addresses are refused. |
| `{ "kind": "mcp", "server": "posthog", "tool": "query", "args": {} }` | Calls a tool of an MCP server your agent already has in `.mcp.json` or its settings. |

A path that leaves the repository is refused. A block that cannot load shows its reason and the rest of the view still draws.

Views that read a database or an API are the older kind, described in [Data views](/editing/data-views/). They are listed under Views too.

### Real data

`composio`, `http` and `mcp` sources are read live. `rows` picks the list in the answer with a short path: keys, `[0]` and `[*]`, for example `$.data[*]`. `refresh` is how many seconds a result is kept before it is read again, from 10 to 86400, 300 by default. A source that fails shows its reason in the block and is read again next time.

A view never holds a secret. An `http` source names a secret, `{ "secret": "API_KEY" }`, and Feega reads the value from `.env` or the team secrets when it calls. A spec with `headers`, `apiKey`, `token` or a password in the open is refused.

## Actions

A `button`, a `form` or the `rowActions` of a table run an action: `composio`, `http` or `mcp`, written like a source with `args`, or for `http` a `method` (POST by default) and a `body`. `{{row.id}}` fills a value of the clicked row and `{{input.email}}` a field of the form.

```json
{ "kind": "table", "source": { "kind": "composio", "tool": "STRIPE_LIST_CHARGES", "rows": "$.data[*]" },
  "rowActions": [{ "label": "Refund", "action": { "kind": "composio", "tool": "STRIPE_CREATE_REFUND", "args": { "charge": "{{row.id}}" } } }] }
```

Feega runs the action, never the page. Before each run you see the exact target and payload and confirm. An action marked `"safe": "read"` (only a GET request or a tool that changes nothing) runs without asking.

Actions are off for every view until you turn them on, once per view, from the dialog of its first action. An agent cannot turn them on. Every run is added to `.feega/views/<id>.log.jsonl` with secrets masked, and the blocks read again after a successful run.

When Data mode has no views, or a view has no rows, **Ask your agent** opens the agent chat with a prompt in the box, not sent. Read it, change it and send it yourself. The prompt asks the agent to inspect the data layer and create views and a functions file, read-only first.

## What the data agent notices

The optional data agent reads facts from the last run of each view, kept in `.feega/cache/view-runs.json`: rows read, time taken and the error of each block. It proposes a fix for a view that has no rows, fails or takes 5 seconds or more, and a view for a data file nobody shows. A folder under `content/` with `*.md` or `*.mdx` files that have frontmatter gets a proposal for a table over its `markdown` source. It follows rules and spends no tokens.

## Pages

A **page** is a view made to be read: a report, a tracker or a doc, full screen, in a narrow reading column. It lives in the same Views list as the dashboards, with a page icon. Ask your agent for one: "write a Q4 report page from `data/mrr.csv`".

A page is a view with `"kind": "page"` at the top. It is made of the blocks above (metric, chart, table, list) and of `markdown` blocks for the text. Inside a markdown block, `# Heading` is a heading, a plain paragraph is a paragraph, `- item` is a list, `> note` is a callout and `---` is a divider.

```json
{
  "kind": "page",
  "title": "Q4 report",
  "blocks": [
    { "kind": "markdown", "text": "# Q4\n\n> Churn doubled in November." },
    { "kind": "metric", "title": "MRR", "source": { "kind": "file", "path": "data/mrr.csv", "format": "csv" }, "agg": "sum", "field": "mrr" }
  ]
}
```

Markdown is drawn as text. Raw HTML and scripts show as the characters that were written, links open only when they start with `http://` or `https://`, and anything else stays plain text.

### Updates

Your agent and your routines change a page with `feega_view` `update`. The page does not change: the new version waits as a proposal in the proposals of the editor, and you accept or discard it. Turn on **Auto-update** in the bar of the page and updates are written straight away. Only you can turn it on, from the page: an agent cannot, and a teammate in a shared session cannot either.

### Share a page

**Share link** in the bar of the page makes a link on `oh.feega.app`. Anyone who has the link can read the page, with no account.

- It is a snapshot of what you see at that moment, drawn as plain HTML. It does not update when the data changes: share again for a newer one.
- It is read only. Buttons and forms are not in it, and the page of the link runs no script.
- The link is a secret of 43 characters. Feega keeps only its hash and the snapshot, and the page asks search engines not to index it.
- **Stop sharing** revokes the link. It answers "not found" from then on. You need to be signed in to share, and your role must allow editing.

## Markdown files

A `markdown` source reads the files of one folder as rows. The glob is a folder and a pattern, such as `content/posts/*.md` or `docs/*.mdx`. Sub folders, `**`, `..` and absolute paths are refused.

Add `writable` to edit them. The key is always `slug`, so you only list the editable `columns` and the `ops`:

```json
{
  "kind": "table",
  "source": { "kind": "markdown", "glob": "content/posts/*.md", "body": true },
  "writable": { "columns": ["title", "draft", "body"], "ops": ["update", "create", "remove"] }
}
```

- Editing a cell changes only that front matter key. Other keys, their order and the text below stay as they were. `body` replaces the text.
- Adding a row creates a file named from `slug`, or from the title.
- Deleting a row moves the file into a `.removed` folder beside the others. Git shows it as a rename and nothing is lost.

Markdown changes use the same switch as every other change: the owner turns changes on, each change shows exactly what it does and waits for a click, and at most 30 happen a minute. Every change is logged in `.feega/views/<id>.log.jsonl`. Nothing outside the folder of the glob is ever written.

## Column display

A table block can say how each column is drawn with `display`, and your agent picks it from the data. It infers the values of an enum from the rows or the schema.

```json
{ "kind": "table", "source": { "fn": "list" }, "display": {
  "status": { "kind": "enum", "values": { "draft": { "label": "Draft", "color": "gray" }, "live": { "label": "Live", "color": "green" } } },
  "price": { "kind": "currency", "code": "EUR" },
  "published": { "kind": "date" },
  "done": { "kind": "progress" },
  "site": { "kind": "link", "label": "Open" }
} }
```

| Kind | Draws |
|---|---|
| `enum` | A chip per value, with a label and a colour. A value you did not list gets a gray chip |
| `badge` | The text as a gray chip |
| `boolean` | A check or a dash. A true or false value with no `display` is drawn this way too |
| `number`, `currency`, `percent` | A formatted number, with `decimals`, a `unit` or a currency `code`. `percent` reads 0.25 as 25% |
| `date`, `relative` | A date, or "3 days ago" |
| `link` | A link that opens in your browser. Only `http` and `https` |
| `avatar` | The initials of a name. Never an image |
| `progress` | A bar for a value from 0 to 1 |
| `code`, `longtext` | Monospace text, or text cut short with the full text on hover |

Colours are names from a fixed palette: `gray`, `orange`, `blue`, `green`, `red`, `yellow`. Any kind also takes `align` (`left`, `right`, `center`) and `width` (`narrow`, `medium`, `wide`). A spec cannot carry CSS, HTML or a script, and every value is drawn as text.

In an editable table the display decides the editor: an enum is a select with only the declared values, a boolean is a toggle, a number or currency is a number input and a date is a date input. Each edit still shows its exact input and asks.

## Functions: your own code, your own service

For a database, Supabase, Airtable or an internal API that no source above reaches, your agent writes a **functions file** next to the view: `.feega/views/<id>.functions.ts` (or `.js`, `.mjs`). It uses the clients and the env of your project. Feega ships no adapter for any service: it runs the functions, wires them to the view and keeps them safe.

```ts
import { db } from '../../src/lib/db';

export async function list(params) {
  return db.post.findMany({ orderBy: { id: 'asc' } });
}
export async function update(key, patch) {
  await db.post.update({ where: { id: key.id }, data: patch });
}
export async function create(row) {
  await db.post.create({ data: row });
}
export async function remove(key) {
  await db.post.delete({ where: { id: key.id } });
}
```

Every function takes plain JSON and returns JSON. `list` returns an array of flat objects, one per row. `create(row)`, `update(key, patch)` and `remove(key)` change one record each. Any other name is a custom action that takes one payload object.

```json
{
  "title": "Posts",
  "functions": { "read": ["search"], "args": { "update": ["object", "object"] } },
  "blocks": [
    { "kind": "table", "source": { "fn": "list" }, "columns": ["id", "title", "published"],
      "writable": { "key": ["id"], "columns": ["title", "published"], "ops": ["update", "create", "remove"] } },
    { "kind": "button", "label": "Reindex", "action": { "fn": "reindex", "payload": { "full": true } } }
  ]
}
```

- **Table source.** `{ "fn": "list" }`, or another function named in `functions.read`, with optional `params` passed as the only input. A table can only load from a read function.
- **Editing a table.** `writable` lists the `key` columns of a row, the `columns` that may be edited (never a key) and the `ops` offered, `update`, `create` and `remove`. Click a cell to edit it, press Enter, and Feega calls `update(key, patch)` with the key of that row and the changed value. `Add row` calls `create(row)` and `Delete` calls `remove(key)`. Only columns in the list can change. The table must load from a function.
- **Buttons, forms and row actions.** `{ "fn": "reindex", "payload": { "id": "{{row.id}}" } }`. A function can never be marked `safe`.
- **Input shape.** `functions.args` lists the type of each input of a function (`string`, `number`, `boolean`, `object`, `array`, `any`). A call that does not match is refused. Output that is not JSON, or a `list` that is not an array of objects, shows as an error in the block.

### How it stays safe

- **Nothing runs until you approve it.** A view with a functions file shows its path, its function names and a **View source** link. Click **Approve this version** once. This holds for read functions too. Any change to the file, to a local file it imports, or to `functions.read` asks again and also turns changes off.
- **Reads run, changes ask.** `list` and the names in `functions.read` run without asking once approved. Every other call shows the function, the file and the exact JSON input, and waits for **Run**. You turn changes on for the view once, from the first of those dialogs. Tick **Do not ask again** to skip the dialog for one function in this view until the file changes. One call per click: there are no bulk changes.
- **A separate process.** Each call runs in a child process in your project folder, never inside the editor, with only `PATH` and the variables your `.env` files declare. No Feega or account token is passed. A call ends after 15 seconds or 1 MB of output, and everything it started is stopped.
- **Text only.** Rows are drawn as text. Control characters are removed.
- **A rate limit.** At most 30 changes a minute per view, for functions and for `composio`, `http` and `mcp` actions alike.
- **A log.** Each call is added to `.feega/views/<id>.log.jsonl` with the time, who, the function, a hash of the input, the outcome and how long it took. Keys that look like credentials are masked.
- **Only you approve.** Approve and turn on changes work from your own editor. A teammate in a shared session can run what you approved, each change after their own confirmation, and cannot approve or turn on anything. An agent cannot either: the `feega_view` tool only writes view files.

The threat model is in the repository, in `docs/adr/0007-view-functions-threat-model.md`.

## The agent tools

The `feega_view` tool of the [Feega MCP](/more/connect-your-agent-via-mcp/) has five actions: `list`, `get`, `create`, `update` and `delete`. They check every view against the same rules as above and refuse a bad one with the reason, for example `blocks[1] needs x and y, the column names to draw`. They write files, so they work without the editor open. They document the functions contract and an example functions file, and they cannot approve, turn on or confirm anything. The same rules check a full dashboard: a funnel with one step, or a default range that the controls do not offer, is refused with the reason.

## Your own tabs of cards

Ask in the chat for "a tab with today's leads, the trend and a report of what changed this week". The agent builds a view and it opens as a tab of its own beside the page, with its icon and name. The **+** menu lists your tabs by name, and they come back after a restart.

A tab is a grid of one to four columns. Each card is one of the blocks above, a Markdown report (headings, tables, code, project pictures, and links like `[pricing](/pricing)` that open that page in its tab), or an **interactive** card: a small piece of HTML, CSS and JavaScript that runs in an isolated frame. It cannot reach Feega, your files or the network. It reads the data of the sources the view declares, keeps a small state saved with the view, can fill the chat input to ask Feega, and can open a page or tab.

By hand: drag the grip of a card to move it, drag its right edge or use **Wider** and **Narrower** in its **...** menu to size it, **Change this** puts the card in the chat input, **Delete** can be undone. The **...** of the tab renames it, changes its icon and lists earlier versions, each save keeps one. Secrets stay in `.env` by name, the tab and the agent only see the name.

The agent tools `feega_view_card_update`, `_card_add`, `_card_move`, `_card_delete`, `_versions`, `_revert`, `_check` and `_screenshot` change one card without rewriting the rest, step back, say what is wrong before showing, and look at the result.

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
