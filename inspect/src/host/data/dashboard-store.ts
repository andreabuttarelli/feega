import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { isDashboardText, parseDashboard, type Dashboard } from './dashboard-spec';

export const VIEWS_DIR = '.feega/views';
const VIEW_FILE = '.json';
const SAFE_ID = /^[A-Za-z0-9][\w-]*$/;
const JSON_INDENT = 2;

export type DashboardRow = { id: string; title: string; description: string; blocks: number; problem?: string; page?: true; autoUpdate?: boolean };

export type Saved = { ok: true; id: string } | { ok: false; problem: string };
export type Read = { ok: true; dashboard: Dashboard } | { ok: false; problem: string };

const missing = (id: string): { ok: false; problem: string } => ({ ok: false, problem: `No view named "${id}"` });

export function dashboardStore(root: string) {
  const dir = join(root, VIEWS_DIR);
  const fileOf = (id: string) => join(dir, `${id}${VIEW_FILE}`);
  const textOf = (id: string) => readFile(fileOf(id), 'utf8').catch(() => null);

  async function list(): Promise<DashboardRow[]> {
    const names = (await readdir(dir).catch(() => [] as string[])).filter((n) => n.endsWith(VIEW_FILE)).sort();
    const rows = await Promise.all(
      names.map(async (name): Promise<DashboardRow | null> => {
        const id = basename(name, VIEW_FILE);
        const text = await textOf(id);
        if (text === null || !isDashboardText(text)) {
          return null;
        }
        const parsed = parseDashboard(text);

        return parsed.ok ? { id, title: parsed.dashboard.title, description: parsed.dashboard.description, blocks: parsed.dashboard.blocks.length, ...(parsed.dashboard.page && { page: true as const, autoUpdate: parsed.dashboard.autoUpdate }) } : { id, title: id, description: '', blocks: 0, problem: parsed.problem };
      })
    );

    return rows.filter((row): row is DashboardRow => row !== null);
  }

  async function has(id: string): Promise<boolean> {
    const text = SAFE_ID.test(id) ? await textOf(id) : null;

    return text !== null && isDashboardText(text);
  }

  async function read(id: string): Promise<Read> {
    const text = SAFE_ID.test(id) ? await textOf(id) : null;
    if (text === null || !isDashboardText(text)) {
      return missing(id);
    }
    const parsed = parseDashboard(text);

    return parsed.ok ? { ok: true, dashboard: parsed.dashboard } : { ok: false, problem: parsed.problem };
  }

  async function save(id: string, raw: unknown): Promise<Saved> {
    if (!SAFE_ID.test(id)) {
      return { ok: false, problem: 'id must be letters, digits, dashes and underscores, for example "weekly-signups"' };
    }
    const parsed = parseDashboard(JSON.stringify(raw));
    if (!parsed.ok) {
      return parsed;
    }
    const existing = await textOf(id);
    if (existing !== null && !isDashboardText(existing)) {
      return { ok: false, problem: `"${id}" is a view that is not a dashboard. Pick another id` };
    }
    await mkdir(dir, { recursive: true });
    await writeFile(fileOf(id), `${JSON.stringify(raw, null, JSON_INDENT)}\n`);

    return { ok: true, id };
  }

  async function remove(id: string): Promise<boolean> {
    if (!(await has(id))) {
      return false;
    }
    await rm(fileOf(id));

    return true;
  }

  async function setAutoUpdate(id: string, on: boolean): Promise<Saved> {
    const text = SAFE_ID.test(id) ? await textOf(id) : null;
    const read = text === null ? null : parseDashboard(text);
    if (text === null || !read?.ok || !read.dashboard.page) {
      return { ok: false, problem: `No page named "${id}"` };
    }

    return save(id, { ...(JSON.parse(text) as Record<string, unknown>), autoUpdate: on });
  }

  return { list, has, read, save, remove, setAutoUpdate };
}
