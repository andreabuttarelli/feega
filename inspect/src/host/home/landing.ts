import { resolve } from 'node:path';
import type { Scaffolded } from '../../../../cli/lib/scaffold/scaffold';
import type { Landing, LandingCall, LandingReply } from '../landing-server';
import type { HomeRow, NewProjectAsk } from '../../../../packages/home-ui/src/host';
import { homeHtml } from './home-html';

export type EditResult = { ok: true } | { ok: false; reason: string };

export type LandingDeps = {
  cwd: string;
  home: string;
  documents: string;
  rows: () => Promise<HomeRow[]>;
  edit: (dir: string) => Promise<EditResult>;
  scaffold: (ask: NewProjectAsk) => Promise<Scaffolded>;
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

  const routes: Record<string, (body: unknown) => Promise<LandingReply>> = {
    'GET /home/api/model': async () => reply({ rows: await deps.rows(), documents: deps.documents }),
    'POST /home/api/open': open,
    'POST /home/api/create': create
  };

  return {
    shown: () => !editing,
    html: homeHtml,
    call: async ({ method, path, body }: LandingCall) => (await routes[`${method} ${path}`]?.(body)) ?? reply({ ok: false }, HTTP_NOT_FOUND)
  };
}
