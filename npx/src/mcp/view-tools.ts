import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { dashboardStore } from '../../../inspect/src/host/data/dashboard-store';
import { PageWrite, forNewPage, updatePage } from '../../../inspect/src/host/data/page-update';
import { Picture, type Tool } from './tools';
import { checkDashboard } from '../../../inspect/src/host/data/dashboard-check';
import { EditOp, editedSpec, type ViewEdit } from '../../../inspect/src/host/data/view-edit';

type Answer = (path: string, ask: { project?: string }) => Promise<Record<string, unknown>>;

const PROPOSAL_ID_CHARS = 8;
const PROJECT = z.string().optional().describe('Project folder; defaults to the folder of the current editor');

export const STRIPE_EXAMPLE = {
  title: 'Revenue',
  description: 'MRR and charges from Stripe, live',
  blocks: [
    { kind: 'metric', title: 'MRR', span: 4, agg: 'sum', field: 'amount', source: { kind: 'composio', tool: 'STRIPE_LIST_SUBSCRIPTIONS', args: { status: 'active', limit: 100 }, rows: '$.data[*]', refresh: 600 } },
    {
      kind: 'table',
      title: 'Latest charges',
      sort: 'created desc',
      limit: 20,
      source: { kind: 'composio', tool: 'STRIPE_LIST_CHARGES', args: { limit: 20 }, rows: '$.data[*]' },
      rowActions: [{ label: 'Refund', action: { kind: 'composio', tool: 'STRIPE_CREATE_REFUND', args: { charge: '{{row.id}}' } } }]
    }
  ]
};

export const FUNCTIONS_EXAMPLE = {
  title: 'Posts',
  functions: { read: ['search'], args: { update: ['object', 'object'] } },
  blocks: [
    {
      kind: 'table',
      title: 'Posts',
      source: { fn: 'list' },
      columns: ['id', 'title', 'status', 'published'],
      display: { status: { kind: 'enum', values: { draft: { label: 'Draft', color: 'gray' }, live: { label: 'Live', color: 'green' } } }, published: { kind: 'date' } },
      writable: { key: ['id'], columns: ['title', 'published'], ops: ['update', 'create', 'remove'] }
    },
    { kind: 'button', label: 'Reindex', action: { fn: 'reindex', payload: { full: true } } }
  ]
};

export const FUNCTIONS_FILE_EXAMPLE = `import { db } from '../../src/lib/db';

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
export async function reindex(payload) {
  return { queued: true };
}`;

export const MARKDOWN_INSTRUCTIONS = `Markdown files, for a folder of .md or .mdx files (posts, docs, changelog): source { "kind": "markdown", "glob": "content/posts/*.md", "body": true }. One folder, no ** and no ... A row has slug (the file name) and the front matter keys. To edit, add "writable": { "columns": ["title", "draft"], "ops": ["update", "create", "remove"] } with no key and no functions file: Feega edits only those keys and keeps the rest of the file, creates new files in the folder and moves a removed file to .removed. Each change still asks for confirmation.`;

export const DISPLAY_INSTRUCTIONS = `Display, how a table column is drawn: add "display": { "<column>": { "kind": ... } } to a table block. Kinds: enum { values: { "<value>": { label?, color } } } draws chips (infer the values from the data or the source schema, for example a status column; an unknown value gets a gray chip), badge (a gray chip of the text), boolean (a check or a dot), number { decimals?, unit? }, currency { code: "EUR", decimals? }, percent { decimals? } (0.25 shows 25%), date, relative (3 days ago), link { label? } (http and https only), avatar (initials of a name, never an image), progress (a bar for 0 to 1), code (mono), longtext (cut, full text on hover). Any kind takes align: left, right or center and width: narrow, medium or wide. Colors are names only: gray, orange, blue, green, red, yellow. No css, html or script is accepted, and everything is drawn as text. In a writable table an enum cell edits through a select with only the declared values, a boolean through a toggle, a number or currency through a number input and a date through a date input; each edit still asks for confirmation.
`;

const FUNCTIONS_INSTRUCTIONS = `Functions, for a service no source above reaches (Prisma, Drizzle, Supabase, Mongo, Airtable, an internal API, a database): write a functions file next to the view, .feega/views/<id>.functions.ts (or .js, .mjs), and use the clients and env of the project. It exports named async functions. Each takes plain JSON and returns JSON: list(params) returns an array of flat row objects, create(row), update(key, patch) and remove(key) change one record each, and any other name is a custom action that takes one payload object. Feega runs a function in a separate process in the project folder with only PATH and what .env files declare (a call ends after 15 seconds or 1 MB of output), and never inside the editor. A table loads from { "fn": "list" } (or { "fn": "search", "params": {} } for a function named in functions.read). "writable": { "key": ["id"], "columns": ["title"], "ops": ["update", "create", "remove"] } makes the cells editable, adds "Add row" and "Delete" and maps them to update(key, patch), create(row) and remove(key), columns being the allow-list (never the key). A button, a form or a row action calls { "fn": "reindex", "payload": { "id": "{{row.id}}" } }. "functions": { "read": ["search"], "args": { "update": ["object", "object"] } } names the extra functions that only read (list always does) and optionally the type of each input (string, number, boolean, object, array, any). Safety, set by Feega and not by you: nothing in the file runs until the user reads and approves that exact version in the editor, and a change to the file, to a local file it imports or to functions.read asks again; read functions then run without asking; every other function shows its name, file and exact input and waits for a click, after the user turns changes on for the view; at most 30 changes a minute; every call is logged in .feega/views/<id>.log.jsonl. You cannot approve, turn on or confirm anything: tell the user to approve the file in Data mode. Write read-only functions first. Never put a secret in the file: read it from process.env.
Example spec: ${JSON.stringify(FUNCTIONS_EXAMPLE)}
${DISPLAY_INSTRUCTIONS}
${MARKDOWN_INSTRUCTIONS}
Example .feega/views/posts.functions.ts:
${FUNCTIONS_FILE_EXAMPLE}
`;

export const PAGE_INSTRUCTIONS = `Pages: a full-screen report, tracker or doc the user reads in the Views list of Data mode. Write it as a view with "kind": "page" at the top: { "kind": "page", "title": "Q4 report", "blocks": [ ... ] }. A page is made of the blocks above (metric, chart, table, list, button) and of markdown blocks for the text, which draw as plain text in a reading column: "# Heading", paragraphs, "- list" items, "> callout" for a highlighted note and "---" for a divider. Markdown is text only: no html, no script, images and links only with http or https, and anything else is drawn as the characters you wrote. Put a markdown block first as the heading and use "section" to group the rest. Example: { "kind": "page", "title": "Q4 report", "blocks": [{ "kind": "markdown", "text": "# Q4\\n\\n> Churn doubled in November." }, { "kind": "metric", "title": "MRR", "source": { "kind": "file", "path": "data/mrr.csv", "format": "csv" }, "agg": "sum", "field": "mrr" }] }. Updates: feega_view_update on a page does not change it. It leaves a proposal in the inbox of the editor, and the user accepts it. Only the user can mark a page as auto-update, from the page itself, and you cannot, so never write "autoUpdate". Sharing: the user shares a page from its header as a read-only link with a snapshot of the data taken at that moment. Buttons and forms do not run from the link. You cannot create or revoke a link.
`;

export const TAB_INSTRUCTIONS = `A view is also a tab of its own: it opens beside the page, with the icon and the name you give it ("icon": chart, table, report, list, calculator, people, money or calendar), and it stays in the project. Make one only for something the person comes back to: leads, a trend, a weekly report, a calculator on their plans. A one-off answer belongs in the chat, not in a tab. Start small, two or three cards, and add as the use grows. Use real data only: read the files, collections and sources of the project, and never write a number you did not read. A card is one block, one to four columns wide ("span": 3, 6, 9 or 12). If a source needs a secret, name the env variable in "secrets" ({ "secret": "ITEMS_KEY" }) and tell the person which NAME to add to .env: never ask for the value, never write it in a view, and never print it. Reports: a markdown card with headings, tables, code, pictures of the project as ![alt](/images/x.png), and links to pages of the site as [pricing](/pricing), which open in their own tab. Interactive: { "kind": "interactive", "id": "calc", "title": "Price calculator", "html": "<input id=seats type=number value=3><b id=out></b>", "css": "...", "js": "feega.ready(function (f) { ... })", "sources": { "plans": { "kind": "file", "path": "data/plans.json", "format": "json" } }, "height": 240 }. It runs in an isolated frame with no network and no access to Feega or the files: it reads only feega.data.<source name> (rows), keeps a small state with feega.setState(obj) and reads it back as feega.state, asks Feego by filling the chat input with feega.ask("text"), and opens a page or tab with feega.open("page" | "view" | "board" | "table", "pricing"). It gets Feega colours as CSS variables --feega-bg, --feega-card, --feega-raised, --feega-text, --feega-muted, --feega-accent, --feega-line, --feega-radius, so use var(--feega-text) and the like and it looks right in light and dark. No external script, stylesheet, font or image: everything inline. After you write a view, call check, fix what it lists, then screenshot to look at it. To change one card without rewriting the rest use card_update, card_add, card_move and card_delete; versions and revert undo a change.
`;

export const VIEW_INSTRUCTIONS = `${TAB_INSTRUCTIONS}A view is a dashboard the user sees in the Data mode of Feega: { "title": "Growth", "description": "optional", "controls": C, "blocks": [ ... ] }. Never code, never a secret: a view is only data, and Feega draws it. Blocks sit on a 12 column grid: "span" is 1 to 12 (a default per kind) and "section" starts a titled section. Every block may carry "title", "span", "section" and, on data blocks, "where": { "column": "value" } to keep only those rows. Kinds, in the order shown: metric, chart, funnel, breakdown, cohort, top, donut, table, list, markdown, button, form.
- metric: { "kind": "metric", "source": S, "agg": "count" | "sum" | "avg" | "min" | "max", "field": "revenue", "by": "day" }. field is needed for every agg but count. With by (the date column) it follows the date range, draws a sparkline and, when the viewer compares, shows the change against the range before. "days": 7 fixes the window and always shows the change.
- chart: { "kind": "chart", "source": S, "chart": "line" | "area" | "bar" | "stacked" | "grouped", "by": "day", "interval": "day" | "week" | "month", "agg": "sum", "field": "visits", "group": "channel" } over time, one series per group value. Or raw columns: { "x": "day", "series": ["visits", "signups"] } (y for one column).
- funnel: { "kind": "funnel", "source": S, "stage": "event", "steps": ["visit", "signup", "paid"], "by": "day" }: the rows at each value of the stage column, with the conversion from the step before.
- breakdown: { "kind": "breakdown", "source": S, "group": "channel", "by": "day", "metrics": [{ "agg": "sum", "field": "revenue", "label": "Revenue" }, { "agg": "count" }], "sort": "Revenue desc", "limit": 10 }: a sortable table.
- cohort: { "kind": "cohort", "source": S, "cohort": "week", "period": "n", "value": "active" }: a retention grid, each period as a share of the first.
- top and donut: { "kind": "top", "source": S, "group": "page", "agg": "count", "by": "day", "limit": 5 }.
- table: { "kind": "table", "source": S, "columns": ["title", "date"], "sort": "date desc", "limit": 20, "by": "date" }.
- list: { "kind": "list", "source": S, "label": "title", "subtitle": "date", "limit": 10 }.
- markdown: { "kind": "markdown", "text": "# Notes" } or { "kind": "markdown", "path": "docs/notes.md" }.
- button: { "kind": "button", "label": "Sync", "action": A }. form: { "kind": "form", "fields": [{ "name": "email", "label": "Email", "type": "text" | "number" }], "submit": "Invite", "action": A } and the action reads the fields as {{input.email}}. A table may carry "rowActions": [{ "label": "Refund", "action": A }], and the action reads the row as {{row.id}}.
C, the shared controls, is optional: { "ranges": ["7d", "30d", "90d", "custom"], "range": "30d", "compare": true, "filters": ["channel"] }. The viewer picks the date range, switches compare and filters on the listed columns, and every block with a "by" follows. Leave controls out for a static view.
S, the source, is one of { "kind": "collection", "id": "posts" } (rows are the front matter of the entries), { "kind": "file", "path": "data/visits.csv", "format": "csv" | "json", "at": "optional.path.in.json" } (inside the repository), { "kind": "flows" } (a row per step of the Flows: flow, step, kind, label, url), { "kind": "checks" } (a row per finding of the agent in the Flows: flow, step, kind, message, route) or { "kind": "analytics", "provider": "posthog" | "plausible" | "ga4", "report": "POSTHOG_RUN_QUERY", "params": {} } (report is the Composio tool slug). Real data, read live and kept in memory for "refresh" seconds (10 to 86400, default 300): { "kind": "composio", "tool": "STRIPE_LIST_CHARGES", "args": {}, "rows": "$.data[*]" } calls a tool of an app the team connected in Feega (find the slug with feega_find_app_tools), { "kind": "http", "url": "https://api.example.com/items", "rows": "$.items[*]", "secrets": { "authorization": { "secret": "API_KEY", "prefix": "Bearer " } } } reads an https address (never a local one), and { "kind": "mcp", "server": "posthog", "tool": "query", "args": {} } calls a tool of an MCP server you already have. "rows" picks the list in the answer: keys, [0] and [*] only.
A, an action, is { "kind": "composio" | "http" | "mcp", ... } like a source, plus "args" or, for http, "method" (POST by default) and "body", and "safe": "read" only on a GET request or a tool that changes nothing. {{row.name}} and {{input.name}} fill in values, and only those. Feega runs an action itself and never the page: before each run the user sees the exact target and payload and confirms, unless it is safe read. Actions stay off for a view until the user turns actions on once in Feega: you cannot turn them on, so tell the user to. Every run is logged in .feega/views/<id>.log.jsonl with secrets masked. Never a secret in a view: credentials are only the NAME of a team secret from .env or the team, in "secrets", and a view with headers, apiKey, token or a password in the open is rejected.
Example, Stripe MRR and a refund on each charge: ${JSON.stringify(STRIPE_EXAMPLE)}
${FUNCTIONS_INSTRUCTIONS}${PAGE_INSTRUCTIONS}Save a view as soon as it is useful and update it as the data grows: a bad spec is rejected with the reason.`;

const ID = z.string().describe('Slug of the view, letters, digits, dashes and underscores, for example weekly-signups. It names the file .feega/views/<id>.json');
const VIEW = z.record(z.string(), z.unknown()).describe('The view: title, optional description and blocks');

const problemOf = (reply: { ok: false; problem: string }) => new Error(reply.problem);

export function viewTools(answer: Answer, cwd: string): Record<string, Tool> {
  async function rootOf(project?: string): Promise<string> {
    const reply = await answer('/root', { project }).catch(() => ({}) as Record<string, unknown>);

    return typeof reply.root === 'string' && reply.root !== '' ? reply.root : (project ?? cwd);
  }

  async function storeOf(project?: string) {
    return dashboardStore(await rootOf(project));
  }

  const fileOf = (id: string) => `.feega/views/${id}.json`;

  async function edit(id: string, change: ViewEdit, project?: string) {
    const store = await storeOf(project);
    const raw = await store.raw(id);
    if (!raw.ok) {
      throw problemOf(raw);
    }
    const edited = editedSpec(raw.spec, change);
    if (!edited.ok) {
      throw problemOf(edited);
    }
    const done = await updatePage({ root: await rootOf(project), now: () => new Date().toISOString(), newId: () => randomUUID().slice(0, PROPOSAL_ID_CHARS) }, id, edited.spec);
    if (!done.ok) {
      throw problemOf(done);
    }

    return done.write === PageWrite.Proposed ? { id, file: fileOf(id), proposed: true, proposal: done.proposal } : { id, file: fileOf(id), cards: edited.spec.blocks.length };
  }

  return {
    feega_view_list: {
      description: 'The views (dashboards) of this project, with the number of blocks of each. A view with a problem says what to fix. They show in the Data mode of the Feega editor.',
      input: { project: PROJECT },
      run: async ({ project }: { project?: string }) => ({ views: await (await storeOf(project)).list() })
    },
    feega_view_get: {
      description: 'The spec of one view, to read before you update it.',
      input: { id: ID, project: PROJECT },
      run: async ({ id, project }: { id: string; project?: string }) => {
        const read = await (await storeOf(project)).read(id);
        if (!read.ok) {
          throw problemOf(read);
        }

        return { id, view: read.dashboard };
      }
    },
    feega_view_create: {
      description: `Create a view: a dashboard of tables, numbers, charts, lists and notes that the user sees in the Data mode of Feega, live. ${VIEW_INSTRUCTIONS}`,
      input: { id: ID, view: VIEW, project: PROJECT },
      run: async ({ id, view, project }: { id: string; view: unknown; project?: string }) => {
        const store = await storeOf(project);
        if (await store.has(id)) {
          throw new Error(`A view named "${id}" already exists. Use update to change it`);
        }
        const saved = await store.save(id, forNewPage(view));
        if (!saved.ok) {
          throw problemOf(saved);
        }

        return { id, file: fileOf(id) };
      }
    },
    feega_view_update: {
      description: `Replace the spec of an existing view with a new full spec. Read it with get first. A page is not changed: the new version waits in the proposals of the editor for the user to accept. ${VIEW_INSTRUCTIONS}`,
      input: { id: ID, view: VIEW, project: PROJECT },
      run: async ({ id, view, project }: { id: string; view: unknown; project?: string }) => {
        const store = await storeOf(project);
        if (!(await store.has(id))) {
          throw new Error(`No view named "${id}"`);
        }
        const done = await updatePage({ root: await rootOf(project), now: () => new Date().toISOString(), newId: () => randomUUID().slice(0, PROPOSAL_ID_CHARS) }, id, view);
        if (!done.ok) {
          throw problemOf(done);
        }

        return done.write === PageWrite.Proposed ? { id, file: fileOf(id), proposed: true, proposal: done.proposal, note: 'The page is unchanged. The user accepts this update in the proposals of the editor.' } : { id, file: fileOf(id) };
      }
    },
    feega_view_card_update: {
      description: 'Change one card of a view without rewriting the others. at is the number of the card, from 0 in the order of feega_view_get. patch holds the keys to change; a key set to null is removed. A page waits for the person to accept it.',
      input: { id: ID, at: z.number().int(), patch: z.record(z.string(), z.unknown()), project: PROJECT },
      run: async ({ id, at, patch, project }: { id: string; at: number; patch: Record<string, unknown>; project?: string }) => edit(id, { op: EditOp.Update, at, patch }, project)
    },
    feega_view_card_add: {
      description: 'Add one card to a view, at the end or at a place (at, from 0). card is one block, for example a metric, table, markdown or interactive.',
      input: { id: ID, card: z.record(z.string(), z.unknown()), at: z.number().int().optional(), project: PROJECT },
      run: async ({ id, card, at, project }: { id: string; card: Record<string, unknown>; at?: number; project?: string }) => edit(id, { op: EditOp.Add, card, at }, project)
    },
    feega_view_card_move: {
      description: 'Put a card in another place: the order the person sees. from and to are numbers from 0.',
      input: { id: ID, from: z.number().int(), to: z.number().int(), project: PROJECT },
      run: async ({ id, from, to, project }: { id: string; from: number; to: number; project?: string }) => edit(id, { op: EditOp.Move, from, to }, project)
    },
    feega_view_card_delete: {
      description: 'Remove one card of a view. A view keeps at least one card.',
      input: { id: ID, at: z.number().int(), project: PROJECT },
      run: async ({ id, at, project }: { id: string; at: number; project?: string }) => edit(id, { op: EditOp.Remove, at }, project)
    },
    feega_view_versions: {
      description: 'The earlier versions of a view, newest first. Every change keeps the text it replaced.',
      input: { id: ID, project: PROJECT },
      run: async ({ id, project }: { id: string; project?: string }) => ({ versions: await (await storeOf(project)).versions(id) })
    },
    feega_view_revert: {
      description: 'Go back to an earlier version of a view. The version you leave is kept too.',
      input: { id: ID, version: z.number().int().describe('A number from versions'), project: PROJECT },
      run: async ({ id, version, project }: { id: string; version: number; project?: string }) => {
        const done = await (await storeOf(project)).revert(id, version);
        if (!done.ok) {
          throw problemOf(done);
        }

        return { id, version, reverted: true };
      }
    },
    feega_view_check: {
      description: 'Say what is wrong with a view before the person sees it: a file that is missing, an env variable a source needs (by NAME, never a value), a script that does not run. Fix what it lists, then check again.',
      input: { id: ID, project: PROJECT },
      run: async ({ id, project }: { id: string; project?: string }) => checkDashboard(await rootOf(project), id)
    },
    feega_view_screenshot: {
      description: 'A picture of a view as the person sees it, in its own tab beside the page. Needs Feega open in this project. Look at it after you write or change a view.',
      input: { id: ID, project: PROJECT },
      run: async ({ id, project }: { id: string; project?: string }) => {
        const steps = JSON.stringify([{ action: 'open', kind: 'view', target: id }]);
        await answer(`/show?${new URLSearchParams({ steps, why: 'to look at the view' })}`, { project });
        const { png } = await answer('/screenshot', { project });
        if (typeof png !== 'string') {
          throw new Error('Feega could not capture the tab. Open the Feega panel and wait for the view to load.');
        }

        return new Picture(png);
      }
    },
    feega_view_delete: {
      description: 'Delete a view. Its data is not touched.',
      input: { id: ID, project: PROJECT },
      run: async ({ id, project }: { id: string; project?: string }) => {
        if (!(await (await storeOf(project)).remove(id))) {
          throw new Error(`No view named "${id}"`);
        }

        return { id, deleted: true };
      }
    }
  };
}
