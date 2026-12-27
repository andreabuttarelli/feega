import { mkdir, readdir, readFile, rm, rmdir, stat, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { isDashboardText, parseDashboard, type Dashboard } from './dashboard-spec';
import type { TabIcon } from './view-icon';

export const VIEWS_DIR = '.feega/views';
export const HISTORY_KEPT = 20;
export const STATE_KEY_MAX_BYTES = 16_384;
const STATE_MAX_BYTES = 65_536;
const HISTORY_DIR = '.history';
const STATE_FILE = '.state.json';
const VERSION_FILE = /^(\d+)\.json$/;
const VERSION_DIGITS = 4;
const VIEW_FILE = '.json';
const SAFE_ID = /^[A-Za-z0-9][\w-]*$/;
const JSON_INDENT = 2;

export type DashboardRow = { id: string; title: string; description: string; icon?: TabIcon; blocks: number; problem?: string; page?: true; autoUpdate?: boolean };

export type Saved = { ok: true; id: string } | { ok: false; problem: string };
export type Version = { version: number; title: string; cards: number; at: number };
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

        return parsed.ok ? { id, title: parsed.dashboard.title, description: parsed.dashboard.description, ...(parsed.dashboard.icon && { icon: parsed.dashboard.icon }), blocks: parsed.dashboard.blocks.length, ...(parsed.dashboard.page && { page: true as const, autoUpdate: parsed.dashboard.autoUpdate }) } : { id, title: id, description: '', blocks: 0, problem: parsed.problem };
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

  async function raw(id: string): Promise<{ ok: true; spec: unknown } | { ok: false; problem: string }> {
    const text = SAFE_ID.test(id) ? await textOf(id) : null;
    if (text === null || !isDashboardText(text)) {
      return missing(id);
    }

    return { ok: true, spec: JSON.parse(text) };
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
    const next = `${JSON.stringify(raw, null, JSON_INDENT)}\n`;
    await mkdir(dir, { recursive: true });
    existing !== null && existing !== next && (await keep(id, existing));
    await writeFile(fileOf(id), next);

    return { ok: true, id };
  }

  const historyOf = (id: string) => join(dir, HISTORY_DIR, id);

  async function numbers(id: string): Promise<number[]> {
    const names = await readdir(historyOf(id)).catch(() => [] as string[]);

    return names.flatMap((name) => (VERSION_FILE.test(name) ? [Number(VERSION_FILE.exec(name)![1])] : [])).sort((a, b) => a - b);
  }

  async function keep(id: string, text: string) {
    const have = await numbers(id);
    await mkdir(historyOf(id), { recursive: true });
    await writeFile(join(historyOf(id), `${String((have.at(-1) ?? 0) + 1).padStart(VERSION_DIGITS, '0')}.json`), text);
    for (const old of have.slice(0, Math.max(0, have.length + 1 - HISTORY_KEPT))) {
      await rm(join(historyOf(id), `${String(old).padStart(VERSION_DIGITS, '0')}.json`));
    }
  }

  const versionFile = (id: string, version: number) => join(historyOf(id), `${String(version).padStart(VERSION_DIGITS, '0')}.json`);

  async function versions(id: string): Promise<Version[]> {
    const rows = await Promise.all(
      (await numbers(id)).map(async (version): Promise<Version | null> => {
        const text = await readFile(versionFile(id, version), 'utf8').catch(() => null);
        const parsed = text === null ? null : parseDashboard(text);

        return parsed?.ok ? { version, title: parsed.dashboard.title, cards: parsed.dashboard.blocks.length, at: (await stat(versionFile(id, version))).mtimeMs } : null;
      })
    );

    return rows.filter((row): row is Version => row !== null).reverse();
  }

  async function revert(id: string, version: number): Promise<Saved> {
    const text = SAFE_ID.test(id) ? await readFile(versionFile(id, version), 'utf8').catch(() => null) : null;
    if (text === null) {
      return { ok: false, problem: `No version ${version} of "${id}"` };
    }

    return save(id, JSON.parse(text));
  }

  const stateFile = (id: string) => join(dir, `${id}${STATE_FILE}`);

  async function stateOf(id: string): Promise<Record<string, unknown>> {
    const text = SAFE_ID.test(id) ? await readFile(stateFile(id), 'utf8').catch(() => null) : null;
    try {
      return text === null ? {} : (JSON.parse(text) as Record<string, unknown>);
    } catch {
      return {};
    }
  }

  async function setState(id: string, key: string, value: unknown): Promise<{ ok: true } | { ok: false; problem: string }> {
    const next = { ...(await stateOf(id)), [key]: value };
    if (JSON.stringify(value).length > STATE_KEY_MAX_BYTES || JSON.stringify(next).length > STATE_MAX_BYTES) {
      return { ok: false, problem: 'The state of a card is too big to keep' };
    }
    await mkdir(dir, { recursive: true });
    await writeFile(stateFile(id), JSON.stringify(next));

    return { ok: true };
  }

  async function remove(id: string): Promise<boolean> {
    if (!(await has(id))) {
      return false;
    }
    await rm(fileOf(id));
    await rm(historyOf(id), { recursive: true, force: true });
    await rmdir(join(dir, HISTORY_DIR)).catch(() => undefined);
    await rm(stateFile(id), { force: true });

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

  return { list, has, read, raw, save, remove, setAutoUpdate, versions, revert, stateOf, setState };
}
