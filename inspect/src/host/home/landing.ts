import { join, resolve } from 'node:path';
import { IMPORT_URL_HINT, importUrlOf } from '../../../../cli/lib/figma-sites/import-url';
import { folderNameOf } from '../../../../cli/lib/figma-sites/project';
import { Verdict } from '../../../../cli/lib/figma-sites/report';
import type { Scaffolded } from '../../../../cli/lib/scaffold/scaffold';
import type { Landing, LandingCall, LandingReply } from '../landing-server';
import { MigrateState, type HomeRow, type MigrateAsk, type MigrateProgress, type NewProjectAsk } from '../../../../packages/home-ui/src/host';
import { homeHtml } from './home-html';

export type EditResult = { ok: true } | { ok: false; reason: string };

export type LandingDeps = {
  cwd: string;
  home: string;
  documents: string;
  rows: () => Promise<HomeRow[]>;
  edit: (dir: string) => Promise<EditResult>;
  scaffold: (ask: NewProjectAsk) => Promise<Scaffolded>;
  migrate: (ask: { url: string; dir: string }, say: (line: string) => void) => Promise<{ verdict: Verdict; lines: string[] }>;
};

const HTTP_OK = 200;
const HTTP_NOT_FOUND = 404;
const HTTP_BAD_REQUEST = 400;
const TILDE = /^~(?=$|[\\/])/;

const reply = (body: unknown, status = HTTP_OK): LandingReply => ({ status, body });

const outcome = (result: EditResult): LandingReply => reply(result);

const bad = (): LandingReply => reply({ ok: false, reason: 'Bad request.' }, HTTP_BAD_REQUEST);

const dirOf = (body: unknown): string | null => {
  const dir = (body as { dir?: unknown } | null)?.dir;

  return typeof dir === 'string' && dir.trim() ? dir.trim() : null;
};

const migrateOf = (body: unknown): MigrateAsk | null => {
  const ask = body as Partial<MigrateAsk> | null;
  const url = typeof ask?.url === 'string' ? importUrlOf(ask.url) : null;

  return url && typeof ask?.parent === 'string' ? { url, parent: ask.parent } : null;
};

const askOf = (body: unknown): NewProjectAsk | null => {
  const ask = body as Partial<NewProjectAsk> | null;

  return ask && typeof ask.parent === 'string' && typeof ask.name === 'string' && ask.stack && ask.template ? (ask as NewProjectAsk) : null;
};

export function homeLanding(deps: LandingDeps): Landing {
  let editing = false;
  const where = (dir: string) => resolve(deps.cwd, dir.replace(TILDE, deps.home));

  const edit = async (dir: string): Promise<EditResult> => {
    const result = await deps.edit(dir);
    editing = editing || result.ok;

    return result;
  };

  const open = async (body: unknown) => {
    const dir = dirOf(body);

    return dir ? outcome(await edit(where(dir))) : bad();
  };

  const create = async (body: unknown) => {
    const ask = askOf(body);
    if (!ask) {
      return bad();
    }

    const made = await deps.scaffold({ ...ask, parent: where(ask.parent) });

    return outcome(made.ok ? await edit(made.dir) : { ok: false, reason: made.reason });
  };

  let job: MigrateProgress = { state: MigrateState.Done, lines: [], reason: '' };

  const finish = (state: MigrateState, reason: string, lines: string[] = job.lines) => void (job = { state, lines, reason });

  const runMigration = async (ask: MigrateAsk) => {
    const dir = join(where(ask.parent), folderNameOf(ask.url));
    const say = (line: string) => void (job = { ...job, lines: [...job.lines, line] });
    try {
      const outcome = await deps.migrate({ url: ask.url, dir }, say);
      const lines = [...job.lines, ...outcome.lines];
      if (outcome.verdict === Verdict.Failed) {
        finish(MigrateState.Failed, outcome.lines.at(-1) ?? '', lines);
        return;
      }

      const opened = await edit(dir);
      finish(opened.ok ? MigrateState.Done : MigrateState.Failed, opened.ok ? '' : opened.reason, lines);
    } catch (error) {
      finish(MigrateState.Failed, (error as Error).message);
    }
  };

  const migrate = async (body: unknown) => {
    const ask = migrateOf(body);
    if (!ask) {
      return outcome({ ok: false, reason: IMPORT_URL_HINT });
    }
    if (job.state === MigrateState.Running) {
      return outcome({ ok: false, reason: 'An import is already running.' });
    }

    job = { state: MigrateState.Running, lines: [], reason: '' };
    void runMigration(ask);

    return outcome({ ok: true });
  };

  const routes: Record<string, (body: unknown) => Promise<LandingReply>> = {
    'GET /home/api/model': async () => reply({ rows: await deps.rows(), documents: deps.documents }),
    'POST /home/api/open': open,
    'POST /home/api/create': create,
    'POST /home/api/migrate': migrate,
    'POST /home/api/migrate-progress': async () => reply(job)
  };

  return {
    shown: () => !editing,
    html: homeHtml,
    call: async ({ method, path, body }: LandingCall) => (await routes[`${method} ${path}`]?.(body)) ?? reply({ ok: false }, HTTP_NOT_FOUND)
  };
}
