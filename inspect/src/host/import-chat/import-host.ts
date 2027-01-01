import { ToView, type ViewMessage } from '../../messages';
import type { AcpId } from '../ai/acp-agents';
import type { ImportedChat } from '../ai/ai-chat';
import { itemsOf, Shown } from './items';
import { listSessions, loadSession, type Found } from './list';
import { parsePasted } from './pasted';
import { Origin, Plan, planOf } from './plan';
import { SOURCES, type ImportSource } from './sources';
import { countOf, type Parsed } from './turns';

export type ImportDeps = { home: () => string; cwd: () => string; installed: () => AcpId[]; start: (chat: ImportedChat, author?: string) => Promise<unknown>; post: (message: ViewMessage) => unknown };

export type SessionAsk = { source: ImportSource; id: string; picked: AcpId | null; request?: string };

export type TextAsk = { text: string; name: string | null; origin: Origin; picked: AcpId | null; request?: string };

const NOT_FOUND = 'That conversation was not found. Open the list again.';
const NO_MESSAGES = 'No messages found in that text.';
const NO_AGENT = 'No coding agent found on this computer.';

const keyOf = (source: ImportSource, id: string): string => `${source}:${id}`;

const pastedFrom = (origin: Origin, name: string | null): string => (origin === Origin.File && name ? `another assistant (file ${name})` : 'another assistant (pasted text)');

export function importHost(deps: ImportDeps) {
  let listed = new Map<string, Found>();

  const done = (error: string | null) => deps.post({ kind: ToView.ImportResult, error });

  async function list() {
    const found = await listSessions({ home: deps.home(), cwd: deps.cwd() });
    listed = new Map(found.map((one) => [keyOf(one.row.source, one.row.id), one]));
    deps.post({ kind: ToView.ImportSessions, rows: found.map((one) => one.row) });
  }

  async function session({ source, id, picked, request }: SessionAsk, author?: string) {
    const found = listed.get(keyOf(source, id));
    if (!found) {
      return done(NOT_FOUND);
    }
    const def = SOURCES[source];
    const planned = planOf({ origin: Origin.Local, resumable: def.resumable, agent: def.agent, picked, installed: deps.installed() });
    if (!planned) {
      return done(NO_AGENT);
    }
    const parsed = await loadSession(found);
    const title = parsed.title || def.label;
    const resume = planned.plan === Plan.Resume;
    await deps.start({ agent: planned.agent, title, items: itemsOf(parsed, resume ? Shown.Open : Shown.Collapsed), session: resume ? found.row.id : null, from: resume ? null : def.label, request }, author);
    done(null);
  }

  async function text({ text: body, name, origin, picked, request }: TextAsk, author?: string) {
    const parsed: Parsed = parsePasted(body);
    if (!countOf(parsed)) {
      return done(NO_MESSAGES);
    }
    const planned = planOf({ origin, resumable: false, agent: null, picked, installed: deps.installed() });
    if (!planned) {
      return done(NO_AGENT);
    }
    await deps.start({ agent: planned.agent, title: parsed.title || (name ?? 'Imported conversation'), items: itemsOf(parsed, Shown.Collapsed), session: null, from: pastedFrom(origin, name), request }, author);
    done(null);
  }

  return { list, session, text };
}
