import { mergeThreeWay } from '../../../../packages/source-map/src/three-way';
import { fileDiffOf } from '../change-diff';
import type { RunStore, SavedRun } from './run-store';
import { FileKind, RunStatus, type RunFile, type RunPullRequest, type RunView } from './run-view';
import type { Checkout, Delta, Leftover, Worktrees } from './worktrees';

export type Applied = { ok: true } | { ok: false; reason: string };

export type Ending = { summary: string; plan: string[] };

export type Authorship = { agent: string; summary: string };

export type Opened = { ok: true; pr: RunPullRequest } | { ok: false; reason: string };

export type RunHost = {
  open: (checkout: Checkout, base: string, title: string, body: string) => Promise<Opened>;
  push: (checkout: Checkout) => Promise<void>;
  merge: (checkout: Checkout, pr: RunPullRequest) => Promise<Applied>;
  close: (checkout: Checkout, pr: RunPullRequest) => Promise<void>;
};

export type RunsDeps = {
  alive?: (chat: string) => boolean;
  host?: RunHost;
  store?: RunStore;
  branch?: () => Promise<string | null>;
  worktrees: Worktrees;
  base: () => Promise<string | null>;
  folderFor?: (branch: string) => Promise<string>;
  working: (folder: string | undefined, path: string) => Promise<Buffer | null>;
  apply: (folder: string | undefined, changes: Delta[], by: Authorship) => Promise<Applied>;
  post: (runs: RunView[]) => unknown;
  newId: () => string;
};

type Row = { view: RunView; checkout: Checkout };

const NUL = 0;
const TITLE_MAX = 72;
const COMMIT_SUBJECT_MAX = 72;
const IGNORED_SHOWN = 3;
const NOT_REVIEWABLE: RunStatus[] = [RunStatus.Working, RunStatus.Applying, RunStatus.Interrupted];
const RECOVERED_AGENT = 'Agent';
const RECOVERED_NOTE = 'Found again from git. Nothing remembered it, but its changes were kept.';
const INTERRUPTED_NOTE = 'The host restarted while the agent was working. Nothing was started again.';

const RESTORED_AS: Record<RunStatus, RunStatus> = {
  [RunStatus.Working]: RunStatus.Working,
  [RunStatus.Review]: RunStatus.Review,
  [RunStatus.Applying]: RunStatus.Review,
  [RunStatus.Conflict]: RunStatus.Review,
  [RunStatus.Failed]: RunStatus.Failed,
  [RunStatus.Interrupted]: RunStatus.Interrupted
};

const titleOf = (prompt: string): string => {
  const line = prompt.split('\n')[0].trim();

  return line.length > TITLE_MAX ? `${line.slice(0, TITLE_MAX - 1).trimEnd()}…` : line;
};

const firstLine = (text: string): string => text.split('\n')[0].trim().slice(0, COMMIT_SUBJECT_MAX);

const ignoredNote = (paths: string[]): string | null => {
  if (paths.length === 0) {
    return null;
  }

  const more = paths.length - IGNORED_SHOWN;

  return `Not in the changes, ignored by git: ${paths.slice(0, IGNORED_SHOWN).join(', ')}${more > 0 ? ` and ${more} more` : ''}.`;
};

const same = (a: Buffer | null, b: Buffer | null) => (a ?? Buffer.alloc(0)).equals(b ?? Buffer.alloc(0));

const binary = (bytes: Buffer | null) => bytes !== null && bytes.includes(NUL);

async function carriedOnto(now: Buffer | null, { path, before, after }: Delta): Promise<Delta | null> {
  if (now === null || before === null || after === null || [now, before, after].some(binary)) {
    return null;
  }

  const merged = await mergeThreeWay(now.toString('utf8'), before.toString('utf8'), after.toString('utf8'));

  return merged === null ? null : { path, before: now, after: Buffer.from(merged, 'utf8') };
}

const kindOf = ({ before, after }: Delta): FileKind => (before === null ? FileKind.Added : after === null ? FileKind.Deleted : FileKind.Modified);

const fileOf = (delta: Delta): RunFile => {
  const unreadable = binary(delta.before) || binary(delta.after);

  return {
    path: delta.path,
    kind: kindOf(delta),
    diff: unreadable ? null : fileDiffOf({ path: delta.path, before: delta.before?.toString('utf8') ?? '', after: delta.after?.toString('utf8') ?? '' })
  };
};

export function agentRuns(deps: RunsDeps) {
  const table = new Map<string, Row>();
  const chats = new Map<string, string>();

  const savedOf = (row: Row, chat: string): Omit<SavedRun, 'project'> => {
    const { id, agent, into, prompt, status, summary, plan, note, pr } = row.view;

    return { id, chat, agent, into, prompt, status, summary, plan, note, pr, checkout: row.checkout };
  };

  const publish = () => {
    for (const row of table.values()) {
      row.view.chat && deps.store?.save(savedOf(row, row.view.chat));
    }

    deps.post([...table.values()].map((row) => structuredClone(row.view)));
  };

  const rowOfChat = (chat: string): Row | undefined => {
    const id = chats.get(chat);

    return id ? table.get(id) : undefined;
  };

  const drop = async (row: Row) => {
    table.delete(row.view.id);
    deps.store?.forget(row.view.id);
    for (const [chat, id] of chats) {
      id === row.view.id && chats.delete(chat);
    }
    await deps.worktrees.remove(row.checkout).catch(() => undefined);
    publish();
  };

  const release = async (row: Row) => {
    if (!(await deps.worktrees.held(row.checkout))) {
      await drop(row);
      return;
    }

    if (row.view.status === RunStatus.Working) {
      Object.assign(row.view, { status: RunStatus.Interrupted, note: INTERRUPTED_NOTE });
      publish();
    }
  };

  async function adopted(saved: Omit<SavedRun, 'project'>): Promise<Row> {
    const lost = saved.status === RunStatus.Working && deps.alive?.(saved.chat) === false;
    const status = lost ? RunStatus.Interrupted : RESTORED_AS[saved.status];
    const row: Row = { checkout: saved.checkout, view: { id: saved.id, chat: saved.chat, agent: saved.agent, branch: saved.checkout.branch, into: saved.into ?? null, prompt: saved.prompt, status, summary: saved.summary, plan: saved.plan, files: [], conflicts: [], note: lost ? INTERRUPTED_NOTE : saved.note, pr: saved.pr } };
    if (status !== RunStatus.Review) {
      return row;
    }

    const delta = await deps.worktrees.delta(row.checkout).catch((error: Error) => error);
    delta instanceof Error ? Object.assign(row.view, { status: RunStatus.Failed, note: delta.message }) : (row.view.files = delta.map(fileOf));

    return row;
  }

  async function restore() {
    const stored = deps.store?.load() ?? [];
    if (!stored.length) {
      return;
    }

    const present = new Set((await deps.worktrees.leftovers().catch(() => [])).map((left) => left.id));
    for (const saved of stored) {
      if (!present.has(saved.id)) {
        deps.store?.forget(saved.id);
        continue;
      }

      table.set(saved.id, await adopted(saved));
      chats.set(saved.chat, saved.id);
    }

    publish();
  }

  const restoring = restore();

  async function begin(agent: string, prompt: string): Promise<Checkout | null> {
    const base = await deps.base();
    if (!base) {
      return null;
    }

    const into = deps.branch ? await deps.branch().catch(() => null) : null;
    const id = deps.newId();
    const checkout = await deps.worktrees.add(id, base);
    table.set(id, { checkout, view: { id, chat: null, agent, branch: checkout.branch, into, prompt, status: RunStatus.Working, summary: '', plan: [], files: [], conflicts: [], note: null, pr: null } });
    publish();

    return checkout;
  }

  function attach(id: string, chat: string) {
    const row = table.get(id);
    if (!row) {
      return;
    }

    row.view.chat = chat;
    chats.set(chat, id);
    publish();
  }

  function began(chat: string) {
    const row = rowOfChat(chat);
    if (!row) {
      return;
    }

    Object.assign(row.view, { status: RunStatus.Working, conflicts: [], note: null });
    publish();
  }

  async function ended(chat: string, { summary, plan }: Ending) {
    const row = rowOfChat(chat);
    if (!row) {
      return;
    }

    const delta = await deps.worktrees.delta(row.checkout, firstLine(summary)).catch((error: Error) => error);
    const ignored = delta instanceof Error ? [] : await deps.worktrees.ignored(row.checkout).catch((): string[] => []);
    if (!table.has(row.view.id)) {
      return;
    }

    Object.assign(row.view, delta instanceof Error ? { status: RunStatus.Failed, summary, plan, note: delta.message } : { status: RunStatus.Review, summary, plan, files: delta.map(fileOf), conflicts: [], note: ignoredNote(ignored) });
    publish();
    await offered(row, summary);
  }

  async function stopped(chat: string) {
    const row = rowOfChat(chat);
    if (!row) {
      return;
    }

    const found = await inspected(row.checkout);
    if (!found || !table.has(row.view.id)) {
      return;
    }

    if (found.delta.length === 0 && found.ignored.length === 0) {
      await release(row);
      return;
    }

    if (row.view.status === RunStatus.Working) {
      Object.assign(row.view, { status: RunStatus.Review, files: found.delta.map(fileOf), note: ignoredNote(found.ignored) });
      publish();
    }
  }

  const inspected = async (checkout: Checkout): Promise<{ delta: Delta[]; ignored: string[] } | null> => {
    try {
      return { delta: await deps.worktrees.delta(checkout), ignored: await deps.worktrees.ignored(checkout) };
    } catch {
      return null;
    }
  };

  const bodyOf = (summary: string, files: RunFile[]): string => [summary, '', ...files.map((file) => `- ${file.kind} ${file.path}`)].join('\n');

  async function offered(row: Row, summary: string) {
    const base = row.view.into ?? (await deps.branch?.()) ?? null;
    if (!deps.host || !base || row.view.files.length === 0) {
      return;
    }

    if (row.view.pr) {
      await deps.host.push(row.checkout).catch(() => undefined);
      return;
    }

    const title = firstLine(summary) || titleOf(row.view.prompt);
    const opened = await deps.host.open(row.checkout, base, title, bodyOf(summary, row.view.files)).catch((): Opened => ({ ok: false, reason: 'host failed' }));
    if (opened.ok && table.has(row.view.id)) {
      row.view.pr = opened.pr;
      publish();
    }
  }

  async function conflictsAmong(delta: Delta[], folder: string | undefined): Promise<{ clean: Delta[]; conflicts: string[] }> {
    const clean: Delta[] = [];
    const conflicts: string[] = [];
    for (const change of delta) {
      const now = await deps.working(folder, change.path);
      if (same(now, change.after)) {
        continue;
      }

      if (same(now, change.before)) {
        clean.push(change);
        continue;
      }

      const carried = await carriedOnto(now, change);
      carried ? clean.push(carried) : conflicts.push(change.path);
    }

    return { clean, conflicts };
  }

  async function targetFolder(into: string | null): Promise<{ ok: true; folder: string | undefined } | { ok: false; reason: string }> {
    if (into === null) {
      return { ok: true, folder: deps.worktrees.root };
    }

    const here = deps.branch ? await deps.branch().catch(() => null) : null;
    if (here === into) {
      return { ok: true, folder: deps.worktrees.root };
    }

    const unavailable = `Could not find or make a folder for ${into}.`;
    if (!deps.folderFor) {
      return { ok: false, reason: unavailable };
    }

    try {
      const folder = await deps.folderFor(into);

      return folder ? { ok: true, folder } : { ok: false, reason: unavailable };
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);

      return { ok: false, reason: `${unavailable} ${reason}` };
    }
  }

  async function approve(id: string) {
    const row = table.get(id);
    if (!row || NOT_REVIEWABLE.includes(row.view.status)) {
      return;
    }

    row.view.status = RunStatus.Applying;
    publish();
    const delta = await deps.worktrees.delta(row.checkout).catch((error: Error) => error);
    if (delta instanceof Error) {
      Object.assign(row.view, { status: RunStatus.Failed, note: delta.message });
      publish();
      return;
    }

    if (row.view.pr && deps.host) {
      const merged = await deps.host.merge(row.checkout, row.view.pr);
      if (!merged.ok) {
        Object.assign(row.view, { status: RunStatus.Failed, note: merged.reason });
        publish();
        return;
      }

      await drop(row);
      return;
    }

    const target = await targetFolder(row.view.into);
    if (!target.ok) {
      Object.assign(row.view, { status: RunStatus.Failed, note: target.reason });
      publish();
      return;
    }

    const found = await conflictsAmong(delta, target.folder);
    if (found.conflicts.length) {
      Object.assign(row.view, { status: RunStatus.Conflict, conflicts: found.conflicts });
      publish();
      return;
    }

    const out = found.clean.length ? await deps.apply(target.folder, found.clean, { agent: row.view.agent, summary: titleOf(row.view.prompt) }) : ({ ok: true } as const);
    if (!out.ok) {
      Object.assign(row.view, { status: RunStatus.Failed, note: out.reason });
      publish();
      return;
    }

    await drop(row);
  }

  async function reject(id: string) {
    const row = table.get(id);
    if (row && row.view.status !== RunStatus.Applying) {
      row.view.pr && (await deps.host?.close(row.checkout, row.view.pr).catch(() => undefined));
      await drop(row);
    }
  }

  function enterable(id: string) {
    const row = table.get(id);

    return row ? { dir: row.checkout.dir, agent: row.view.agent, working: row.view.status === RunStatus.Working } : null;
  }

  async function closeAll(keeping: (view: RunView) => boolean = () => false) {
    await Promise.all([...table.values()].filter((row) => !keeping(row.view)).map(release));
    await sweep();
  }

  async function sweep() {
    await restoring;
    const known = new Set([...table.keys()]);
    const stale = (await deps.worktrees.leftovers().catch(() => [])).filter((left) => !known.has(left.id));
    await Promise.all(stale.map(recovered));
    table.size && publish();
  }

  async function recovered(left: Leftover) {
    const checkout = await deps.worktrees.held(left);
    if (!checkout) {
      await deps.worktrees.remove(left).catch(() => undefined);
      return;
    }

    const saved = { id: left.id, chat: '', agent: RECOVERED_AGENT, into: null, prompt: left.branch, status: RunStatus.Review, summary: '', plan: [], note: RECOVERED_NOTE, pr: null, checkout };
    table.set(left.id, await adopted(saved));
  }

  return { begin, attach, began, ended, stopped, approve, reject, closeAll, sweep, restored: () => restoring, checkoutOf: (id: string) => table.get(id)?.checkout ?? null, show: publish, dirOf: (chat: string) => rowOfChat(chat)?.checkout.dir ?? null, enterable, list: () => [...table.values()].map((row) => row.view) };
}

export type AgentRuns = ReturnType<typeof agentRuns>;
