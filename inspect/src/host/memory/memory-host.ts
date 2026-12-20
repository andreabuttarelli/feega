import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { LOG_FILE, By, Scope, Status, lineOf, ownedBy, parseLog, pendingOf, recentOf, type Change, type Decision, type Entry } from '../../memory/memory-log';
import { OpKind, apply, type Op } from '../../memory/memory-ops';
import { SHARED_FILE, agentFile, lineDelta, notesOf } from '../../memory/memory-text';
import type { MemoryView, PartView, PendingRow } from '../../memory/memory-view';
import { writeAtomic } from '../settings-safe/atomic-write';
import { UNATTENDED } from './taint';

const SLUG = /^[a-z0-9][a-z0-9-]*$/;
const ATTRIBUTES_FILE = '.feega/.gitattributes';
const MERGE_RULES = ['MEMORY.md merge=union', 'memory-log.jsonl merge=union'];
const ALLOW = 'Allow';
const NO_AGENT = 'This chat belongs to no agent. Write to the shared memory with scope shared.';
const RECENT_ROWS = 15;
const VERSION_CHARS = 12;
const STALE = 'The file changed while you were editing. Showing the latest version, nothing was overwritten.';
const BAD_AGENT = 'That is not an agent name.';
const NOT_PENDING = 'That change is not waiting for an answer.';

export enum Outcome {
  Applied = 'applied',
  Pending = 'pending',
  Rejected = 'rejected',
  Refused = 'refused'
}

export type ChatFacts = { slug: string | null; taint: string | null };

export type MemoryAsk = { chat: string; scope: Scope; op: Op };

export type Reply = { outcome: Outcome; note: string; id?: string };

export type Listed = { file: string; notes: string[] } | { error: string };

export type MemoryHostDeps = {
  root: () => string;
  chat: (id: string) => ChatFacts | null;
  confirm: (question: string, yes: string) => Promise<boolean>;
  now: () => number;
  newId: () => string;
  waitMs: number;
  taintAsks: () => boolean;
  changed?: (slug: string | null) => void;
};

type Place = { scope: Scope; agent: string | null; file: string };

const placeOf = (scope: Scope, slug: string | null): Place | null => {
  if (scope === Scope.Shared) {
    return { scope, agent: null, file: SHARED_FILE };
  }

  return slug !== null && SLUG.test(slug) ? { scope, agent: slug, file: agentFile(slug) } : null;
};

const questionOf = (place: Place, op: Op, taint: string): string => {
  const where = place.agent ? `the memory of ${place.agent}` : 'the shared memory';
  const what = op.kind === OpKind.Remember ? `remember "${op.text}"` : op.kind === OpKind.Update ? `change the note about "${op.match}" to "${op.text}"` : `forget the note about "${op.match}"`;

  return `An agent wants to ${what} in ${where}. Feega asks first because ${taint}.`;
};

const opOf = (change: Change): Op | null => {
  switch (change.op) {
    case OpKind.Remember:
      return change.text === null ? null : { kind: OpKind.Remember, text: change.text };
    case OpKind.Update:
      return change.text === null || change.match === null ? null : { kind: OpKind.Update, match: change.match, text: change.text };
    case OpKind.Forget:
      return change.match === null ? null : { kind: OpKind.Forget, match: change.match };
    case OpKind.Edit:
      return null;
  }
};

const versionOf = (text: string): string => createHash('sha1').update(text).digest('hex').slice(0, VERSION_CHARS);

const textOfOp = (op: Op): string | null => (op.kind === OpKind.Forget ? null : op.text);

const matchOfOp = (op: Op): string | null => (op.kind === OpKind.Remember ? null : op.match);

export function memoryHost(deps: MemoryHostDeps) {
  let line: Promise<unknown> = Promise.resolve();

  const serial = <T>(work: () => Promise<T>): Promise<T> => {
    const run = line.then(work);
    line = run.catch(() => undefined);

    return run;
  };

  const textAt = (file: string): Promise<string> => readFile(join(deps.root(), file), 'utf8').catch(() => '');

  const entries = async (): Promise<Entry[]> => parseLog(await textAt(LOG_FILE));

  async function ensureMergeRules(): Promise<void> {
    const file = join(deps.root(), ATTRIBUTES_FILE);
    const have = (await readFile(file, 'utf8').catch(() => '')).split('\n');
    const missing = MERGE_RULES.filter((rule) => !have.includes(rule));
    if (missing.length) {
      await writeFile(file, [...have.filter(Boolean), ...missing].join('\n') + '\n');
    }
  }

  async function append(entry: Entry): Promise<void> {
    const file = join(deps.root(), LOG_FILE);
    await mkdir(dirname(file), { recursive: true });
    await ensureMergeRules();
    await appendFile(file, lineOf(entry));
  }

  const changeOf = (ask: MemoryAsk, place: Place | null, status: Status, taint: string | null, note: string | null, id = deps.newId()): Change => ({ type: 'change', id, at: deps.now(), scope: ask.scope, agent: place?.agent ?? null, chat: ask.chat, by: By.Agent, op: ask.op.kind, text: textOfOp(ask.op), match: matchOfOp(ask.op), status, taint, wrote: null, removed: null, note });

  async function applyTo(place: Place, op: Op, log: Entry[]) {
    const owned = ownedBy(log, place.scope, place.agent);
    const out = apply(await textAt(place.file), op, owned);
    if (out.ok) {
      await writeAtomic(join(deps.root(), place.file), out.file);
    }

    return out;
  }

  const direct = (ask: MemoryAsk, place: Place, taint: string | null): Promise<Reply> =>
    serial(async () => {
      const out = await applyTo(place, ask.op, await entries());
      if (!out.ok) {
        await append({ ...changeOf(ask, place, Status.Refused, taint, out.error) });

        return { outcome: Outcome.Refused, note: out.error };
      }
      const change = { ...changeOf(ask, place, Status.Applied, taint, null), wrote: out.wrote, removed: out.removed };
      await append(change);

      return { outcome: Outcome.Applied, note: 'Saved.', id: change.id };
    });

  async function settle(id: string, approved: boolean): Promise<Reply> {
    return serial(async () => {
      const log = await entries();
      const change = pendingOf(log).find((each) => each.id === id);
      const op = change ? opOf(change) : null;
      if (!change || !op) {
        return { outcome: Outcome.Refused, note: NOT_PENDING };
      }
      const place = placeOf(change.scope, change.agent);
      const done = (status: Decision['status'], wrote: string | null, removed: string | null, note: string | null) => append({ type: 'decision', id, at: deps.now(), status, wrote, removed, note });
      if (!approved || !place) {
        await done(Status.Rejected, null, null, null);

        return { outcome: Outcome.Rejected, note: 'The user said no. Nothing was saved.', id };
      }

      const out = await applyTo(place, op, log);
      if (!out.ok) {
        await done(Status.Rejected, null, null, out.error);

        return { outcome: Outcome.Refused, note: out.error, id };
      }
      await done(Status.Approved, out.wrote, out.removed, null);

      return { outcome: Outcome.Applied, note: 'The user approved. Saved.', id };
    });
  }

  async function asking(ask: MemoryAsk, place: Place, taint: string): Promise<Reply> {
    const change = await serial(async () => {
      const pending = changeOf(ask, place, Status.Pending, taint, null);
      await append(pending);

      return pending;
    });
    const settled = deps.confirm(questionOf(place, ask.op, taint), ALLOW).then((yes) => settle(change.id, yes)).then((reply) => (deps.changed?.(place.agent), reply));
    const unanswered = new Promise<null>((resolve) => setTimeout(resolve, deps.waitMs, null));
    settled.catch(() => undefined);

    return (await Promise.race([settled, unanswered])) ?? { outcome: Outcome.Pending, note: 'Waiting for the user to approve it in Feega. Carry on without it.', id: change.id };
  }

  async function write(ask: MemoryAsk): Promise<Reply> {
    const facts = deps.chat(ask.chat) ?? { slug: null, taint: UNATTENDED };
    const place = placeOf(ask.scope, facts.slug);
    if (!place) {
      return { outcome: Outcome.Refused, note: NO_AGENT };
    }

    const reply = await (facts.taint === null || !deps.taintAsks() ? direct(ask, place, facts.taint) : asking(ask, place, facts.taint));
    deps.changed?.(facts.slug);

    return reply;
  }

  async function list({ chat, scope }: { chat: string; scope: Scope }): Promise<Listed> {
    const place = placeOf(scope, deps.chat(chat)?.slug ?? null);
    if (!place) {
      return { error: NO_AGENT };
    }
    const notes = notesOf(await textAt(place.file)).flatMap((block) => (/^[-*] /.test(block) ? [block.replace(/^[-*] /, '').replace(/\s+/g, ' ').trim()] : []));

    return { file: place.file, notes };
  }

  async function part(place: Place | null, file: string): Promise<PartView> {
    const text = place ? await textAt(place.file) : '';

    return { file, text, version: versionOf(text) };
  }

  async function view(slug: string, notice: string | null = null): Promise<MemoryView> {
    const log = await entries();
    const mine = placeOf(Scope.Agent, slug);
    const pending: PendingRow[] = pendingOf(log)
      .filter((change) => change.scope === Scope.Shared || change.agent === slug)
      .map((change) => ({ id: change.id, scope: change.scope, line: recentOf([change], 1)[0].line, taint: change.taint ?? '' }));

    return { slug, shared: await part(placeOf(Scope.Shared, null), SHARED_FILE), agent: await part(mine, agentFile(slug)), pending, recent: recentOf(log, RECENT_ROWS), notice };
  }

  async function edit({ slug, scope, text, base }: { slug: string; scope: Scope; text: string; base: string }): Promise<MemoryView> {
    const place = placeOf(scope, slug);
    if (!place) {
      return view(slug, BAD_AGENT);
    }

    const stale = await serial(async () => {
      const before = await textAt(place.file);
      if (versionOf(before) !== base) {
        return true;
      }
      const { added, removed } = lineDelta(before, text);
      if (added === 0 && removed === 0) {
        return false;
      }
      await writeAtomic(join(deps.root(), place.file), text);
      await append({ type: 'change', id: deps.newId(), at: deps.now(), scope, agent: place.agent, chat: null, by: By.User, op: OpKind.Edit, text: null, match: null, status: Status.Applied, taint: null, wrote: null, removed: null, note: `+${added} -${removed} lines` });

      return false;
    });

    return view(slug, stale ? STALE : null);
  }

  return { write, list, view, edit, decide: settle, pending: async (): Promise<Change[]> => pendingOf(await entries()), recent: async (count: number): Promise<Entry[]> => (await entries()).slice(-count) };
}

export type MemoryHost = ReturnType<typeof memoryHost>;
