import { z } from 'zod';
import { dashboardStore } from '../../../inspect/src/host/data/dashboard-store';
import type { Tool } from './tools';

type Answer = (path: string, ask: { project?: string }) => Promise<Record<string, unknown>>;

const PROJECT = z.string().optional().describe('Project folder; defaults to the folder of the current editor');

export const VIEW_INSTRUCTIONS = `A view is a dashboard the user sees in the Data mode of Feega: { "title": "Growth", "description": "optional", "controls": C, "blocks": [ ... ] }. Never code, never a secret: a view is only data, and Feega draws it. Blocks sit on a 12 column grid: "span" is 1 to 12 (a default per kind) and "section" starts a titled section. Every block may carry "title", "span", "section" and, on data blocks, "where": { "column": "value" } to keep only those rows. Kinds, in the order shown: metric, chart, funnel, breakdown, cohort, top, donut, table, list, markdown.
- metric: { "kind": "metric", "source": S, "agg": "count" | "sum" | "avg" | "min" | "max", "field": "revenue", "by": "day" }. field is needed for every agg but count. With by (the date column) it follows the date range, draws a sparkline and, when the viewer compares, shows the change against the range before. "days": 7 fixes the window and always shows the change.
- chart: { "kind": "chart", "source": S, "chart": "line" | "area" | "bar" | "stacked" | "grouped", "by": "day", "interval": "day" | "week" | "month", "agg": "sum", "field": "visits", "group": "channel" } over time, one series per group value. Or raw columns: { "x": "day", "series": ["visits", "signups"] } (y for one column).
- funnel: { "kind": "funnel", "source": S, "stage": "event", "steps": ["visit", "signup", "paid"], "by": "day" }: the rows at each value of the stage column, with the conversion from the step before.
- breakdown: { "kind": "breakdown", "source": S, "group": "channel", "by": "day", "metrics": [{ "agg": "sum", "field": "revenue", "label": "Revenue" }, { "agg": "count" }], "sort": "Revenue desc", "limit": 10 }: a sortable table.
- cohort: { "kind": "cohort", "source": S, "cohort": "week", "period": "n", "value": "active" }: a retention grid, each period as a share of the first.
- top and donut: { "kind": "top", "source": S, "group": "page", "agg": "count", "by": "day", "limit": 5 }.
- table: { "kind": "table", "source": S, "columns": ["title", "date"], "sort": "date desc", "limit": 20, "by": "date" }.
- list: { "kind": "list", "source": S, "label": "title", "subtitle": "date", "limit": 10 }.
- markdown: { "kind": "markdown", "text": "# Notes" } or { "kind": "markdown", "path": "docs/notes.md" }.
C, the shared controls, is optional: { "ranges": ["7d", "30d", "90d", "custom"], "range": "30d", "compare": true, "filters": ["channel"] }. The viewer picks the date range, switches compare and filters on the listed columns, and every block with a "by" follows. Leave controls out for a static view.
S, the source, is one of { "kind": "collection", "id": "posts" } (rows are the front matter of the entries), { "kind": "file", "path": "data/visits.csv", "format": "csv" | "json", "at": "optional.path.in.json" } (inside the repository), { "kind": "flows" } (a row per step of the Flows: flow, step, kind, label, url), { "kind": "checks" } (a row per finding of the agent in the Flows: flow, step, kind, message, route) or { "kind": "analytics", "provider": "posthog" | "plausible" | "ga4", "report": "events", "params": {} } (the team connector, when it is connected). Save a view as soon as it is useful and update it as the data grows: a bad spec is rejected with the reason.`;

const ID = z.string().describe('Slug of the view, letters, digits, dashes and underscores, for example weekly-signups. It names the file .feega/views/<id>.json');
const VIEW = z.record(z.string(), z.unknown()).describe('The view: title, optional description and blocks');

const problemOf = (reply: { ok: false; problem: string }) => new Error(reply.problem);

export function viewTools(answer: Answer, cwd: string): Record<string, Tool> {
  async function storeOf(project?: string) {
    const reply = await answer('/root', { project }).catch(() => ({}) as Record<string, unknown>);

    return dashboardStore(typeof reply.root === 'string' && reply.root !== '' ? reply.root : (project ?? cwd));
  }

  const fileOf = (id: string) => `.feega/views/${id}.json`;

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
        const saved = await store.save(id, view);
        if (!saved.ok) {
          throw problemOf(saved);
        }

        return { id, file: fileOf(id) };
      }
    },
    feega_view_update: {
      description: `Replace the spec of an existing view with a new full spec. Read it with get first. ${VIEW_INSTRUCTIONS}`,
      input: { id: ID, view: VIEW, project: PROJECT },
      run: async ({ id, view, project }: { id: string; view: unknown; project?: string }) => {
        const store = await storeOf(project);
        if (!(await store.has(id))) {
          throw new Error(`No view named "${id}"`);
        }
        const saved = await store.save(id, view);
        if (!saved.ok) {
          throw problemOf(saved);
        }

        return { id, file: fileOf(id) };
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
