import { z } from 'zod';
import { dashboardStore } from '../../../inspect/src/host/data/dashboard-store';
import type { Tool } from './tools';

type Answer = (path: string, ask: { project?: string }) => Promise<Record<string, unknown>>;

const PROJECT = z.string().optional().describe('Project folder; defaults to the folder of the current editor');

export const VIEW_INSTRUCTIONS = `A view is a dashboard the user sees in the Data mode of Feega: { "title": "Blog", "description": "optional", "blocks": [ ... ] }. Never code, never a secret: a view is only data. Each block is one of metric, chart, table, list, markdown, in the order shown.
- metric: { "kind": "metric", "title": "Posts", "source": S, "agg": "count" | "sum" | "avg" | "min" | "max", "field": "views", "by": "date", "days": 7 }. field is needed for every agg but count. by and days add a delta: the last days against the days before, as a percentage.
- chart: { "kind": "chart", "source": S, "x": "day", "y": "visits", "chart": "line" | "bar" }. x and y are column names, y is a number.
- table: { "kind": "table", "source": S, "columns": ["title", "date"], "sort": "date desc", "limit": 20 }.
- list: { "kind": "list", "source": S, "label": "title", "subtitle": "date", "limit": 10 }.
- markdown: { "kind": "markdown", "text": "# Notes" } or { "kind": "markdown", "path": "docs/notes.md" }.
Every block may carry a "title". S is { "kind": "collection", "id": "posts" } for a content collection of the project, whose rows are the front matter of its entries, or { "kind": "file", "path": "data/visits.csv", "format": "csv" | "json", "at": "optional.path.in.json" } for a file inside the repository. Save a view as soon as it is useful and update it as the data grows: a bad spec is rejected with the reason.`;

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
