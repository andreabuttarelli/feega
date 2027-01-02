import type { FeegoLook } from '../../../packages/faces/src';
import { merged, railOf, syncedOf, type SyncedRail } from '../../../packages/rail-sync/src';
import type { Run } from '../state/runs';
import { type InboxMark, ItemKind, NO_PROJECT, Route, type AdoptItem, type AgentState, type Attach, type BoardRef, type ChatSetup, type ImageRef, type Imported, type Item, type Pictures, type FileView, type Proposal, type Rail, type Roster, type Routine, type Session, type StartTarget, type Subagent, type Thread, type ThreadEvent, type Transport, type Unsubscribe, type Verdict, type Comment, type Comments, type DirectionSet, type Restored, type Versions } from './types';
import { AWAY_NOTICE, isAway, rawIdOf, withoutCopies } from './away';

export type Source = { id: string; label: string; project?: string | null; reachable?: boolean; scoped?: boolean; transport: Transport };

const SEPARATOR = '|';
const SOURCE_TIMEOUT_MS = 8000;
const COMPUTER_OFF = 'That computer is off.';

const within = <T,>(ms: number, work: Promise<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('The computer did not answer in time.')), ms);
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });

const join = (source: string, id: string) => `${source}${SEPARATOR}${id}`;

const isFreeSpace = (source: Source): boolean => source.project === NO_PROJECT;

const projectOf = (source: Source, reported: string): string => (isFreeSpace(source) ? '' : source.project || reported || source.label);

const projectFor = (source: Source, { id, project, free }: Thread): string => ((free && !isFreeSpace(source)) || isAway(id) ? project : projectOf(source, project));

const CLOUD = 'Feega Cloud';

const placeOf = (source: Source): string => (source.scoped ? CLOUD : source.label);

const joinThread = (source: Source, thread: Thread): Thread => ({ ...thread, ...(isFreeSpace(source) && { free: true as const }), id: join(source.id, thread.id), project: projectFor(source, thread), place: placeOf(source), parent: thread.parent ? join(source.id, thread.parent) : null });

const joinRail = (source: Source, threads: Thread[], rail: Rail | null): Rail | null => {
  if (!rail) {
    return null;
  }

  const synced = rail.synced !== undefined;
  const ids = new Map<string, string>();
  threads.forEach((thread) => {
    const raw = rawIdOf(thread.id);
    if (!ids.has(raw)) {
      ids.set(raw, join(source.id, thread.id));
    }
  });
  const groupIds = new Set(rail.groups.map((group) => group.id));
  const chatId = (raw: string): string => {
    const found = ids.get(raw);
    if (found !== undefined) {
      return found;
    }

    return synced ? raw : join(source.id, raw);
  };
  const groupId = (id: string): string => (synced ? id : join(source.id, id));
  const pinId = (id: string): string => (groupIds.has(id) ? groupId(id) : chatId(id));

  return {
    ...(synced && { synced: rail.synced }),
    groups: rail.groups.map((group) => ({ id: groupId(group.id), name: group.name, chats: group.chats.map(chatId) })),
    pins: rail.pins.map(pinId)
  };
};

const mergeRails = (sources: Source[], latest: Map<string, { threads: Thread[]; rail: Rail | null }>, rails: Rail[]): Rail | null => {
  if (rails.length === 0) {
    return null;
  }
  const allIds = new Map<string, string>();
  for (const source of sources) {
    const threads = latest.get(source.id)?.threads ?? [];
    for (const thread of threads) {
      const prefix = `${source.id}${SEPARATOR}`;
      const local = thread.id.startsWith(prefix) ? thread.id.slice(prefix.length) : thread.id;
      const raw = rawIdOf(local);
      if (!allIds.has(raw)) {
        allIds.set(raw, thread.id);
      }
    }
  }
  const resolve = (id: string): string => allIds.get(id) ?? id;
  const syncedRails: SyncedRail[] = [];
  const legacyRails: Rail[] = [];
  for (const rail of rails) {
    const one = rail.synced === undefined ? null : syncedOf(rail.synced);
    if (one) {
      syncedRails.push(one);
      continue;
    }
    legacyRails.push(rail);
  }
  const groups: Rail['groups'] = [];
  const byId = new Map<string, Rail['groups'][number]>();
  const pins: string[] = [];
  let whole: SyncedRail | null = null;

  if (syncedRails.length > 0) {
    whole = syncedRails.reduce((acc, one) => merged(acc, one));
    const read = railOf(whole);
    const syncedGroupIds = new Set(whole.groups.map((group) => group.id));
    for (const group of read.groups) {
      const made = { id: group.id, name: group.name, chats: group.chats.map(resolve) };
      byId.set(group.id, made);
      groups.push(made);
    }
    for (const pin of read.pins) {
      const kept = syncedGroupIds.has(pin) ? pin : resolve(pin);
      if (!pins.includes(kept)) {
        pins.push(kept);
      }
    }
  }

  const allGroupIds = new Set(byId.keys());
  for (const rail of legacyRails) {
    for (const group of rail.groups) {
      allGroupIds.add(group.id);
    }
  }
  for (const rail of legacyRails) {
    for (const group of rail.groups) {
      const chats = group.chats.map(resolve);
      const known = byId.get(group.id);
      if (known) {
        for (const chat of chats) {
          if (!known.chats.includes(chat)) {
            known.chats.push(chat);
          }
        }
        if (known.name === null && group.name !== null) {
          known.name = group.name;
        }
        continue;
      }
      const made = { id: group.id, name: group.name, chats };
      byId.set(group.id, made);
      groups.push(made);
    }
    for (const pin of rail.pins) {
      const kept = allGroupIds.has(pin) ? pin : resolve(pin);
      if (!pins.includes(kept)) {
        pins.push(kept);
      }
    }
  }

  return { groups, pins, ...(whole && { synced: whole }) };
};

export const inProject = <T extends { project: string }>(items: T[], project: string | null): T[] => (project === null ? items : items.filter((item) => item.project === project));

export const projectNames = (threads: Thread[], proposals: Proposal[]): string[] => [...new Set([...threads, ...proposals].map((item) => item.project))];

const FIRST_LIST_MS = 1000;

export class Hub implements Transport {
  readonly route = Route.Host;

  constructor(private sources: Source[], private timeoutMs: number = SOURCE_TIMEOUT_MS, private lastCards: Map<string, Proposal[]> = new Map()) {}

  get cards(): Map<string, Proposal[]> {
    return this.lastCards;
  }

  private owner(id: string): { source: Source; local: string } {
    const cut = id.indexOf(SEPARATOR);
    const source = this.sources.find((candidate) => candidate.id === id.slice(0, cut));
    if (!source) {
      throw new Error(`No connected computer named ${id.slice(0, cut)}.`);
    }

    return { source, local: id.slice(cut + 1) };
  }

  private async gather<T>(read: (source: Source) => Promise<T[]>): Promise<T[]> {
    const settled = await Promise.allSettled(this.sources.map((source) => within(this.timeoutMs, read(source))));

    return settled.flatMap((result) => (result.status === 'fulfilled' ? result.value : []));
  }

  kept(threadId: string): Promise<Item[]> {
    const { source, local } = this.owner(threadId);

    return source.transport.kept?.(local) ?? Promise.resolve([]);
  }

  async listThreads(): Promise<Thread[]> {
    const rows = await this.gather(async (source) => (await source.transport.listThreads()).map((thread) => joinThread(source, thread)));

    return withoutCopies(rows).sort((a, b) => b.updatedAt - a.updatedAt);
  }

  watchThreads(listener: (list: { threads: Thread[]; rail: Rail | null }) => void): Unsubscribe {
    const latest = new Map<string, { threads: Thread[]; rail: Rail | null }>();
    let stopped = false;
    let waited = false;
    const late = setTimeout(() => {
      waited = true;
      latest.size > 0 && emit();
    }, FIRST_LIST_MS);
    const emit = (): void => {
      if (stopped || (!waited && !this.sources.every((source) => latest.has(source.id)))) {
        return;
      }

      const rows = this.sources.flatMap((source) => latest.get(source.id)?.threads ?? []);
      const rails = this.sources.flatMap((source) => {
        const rail = latest.get(source.id)?.rail;

        return rail ? [rail] : [];
      });
      const rail = mergeRails(this.sources, latest, rails);
      listener({ threads: withoutCopies(rows).sort((a, b) => b.updatedAt - a.updatedAt), rail });
    };
    const take = (source: Source, threads: Thread[], rail: Rail | null): void => {
      latest.set(source.id, { threads: threads.map((thread) => joinThread(source, thread)), rail: joinRail(source, threads, rail) });
      emit();
    };
    const seed = async (source: Source): Promise<void> => {
      const threads = await within(this.timeoutMs, source.transport.listThreads()).catch(() => []);
      latest.has(source.id) || take(source, threads, null);
    };
    const stops = this.sources.map((source) => {
      const watch = source.transport.watchThreads?.bind(source.transport);
      if (!watch) {
        return () => undefined;
      }

      return watch((list) => take(source, list.threads, list.rail));
    });

    this.sources.forEach((source) => void seed(source));

    return () => {
      stopped = true;
      clearTimeout(late);
      stops.forEach((stop) => stop());
    };
  }

  private first(): Source {
    const own = this.sources.filter((candidate) => !candidate.scoped);
    const source = own.find((candidate) => candidate.reachable !== false) ?? own[0];
    if (!source) {
      throw new Error('Connect a computer first.');
    }

    return source;
  }

  async start(text: string, target?: StartTarget, attach?: Attach): Promise<string> {
    const { computer, ...asked } = target ?? {};
    const source = computer === undefined ? this.first() : this.sources.find((candidate) => candidate.id === computer && !candidate.scoped);
    if (!source || (computer !== undefined && source.reachable === false)) {
      throw new Error(COMPUTER_OFF);
    }

    return join(source.id, await source.transport.start(text, target && (asked as StartTarget), attach));
  }

  async adopt(agent: string, items: AdoptItem[], chat?: string): Promise<string> {
    if (chat !== undefined) {
      const { source, local } = this.owner(chat);
      if (!source.transport.adopt) {
        throw new Error('Not supported.');
      }

      return join(source.id, await source.transport.adopt(agent, items, local));
    }

    const source = this.first();
    if (!source.transport.adopt) {
      throw new Error('Not supported.');
    }

    return join(source.id, await source.transport.adopt(agent, items));
  }

  roster(): Promise<Roster> {
    return this.first().transport.roster();
  }

  setAgentState(slug: string, state: AgentState): Promise<void> {
    return this.first().transport.setAgentState(slug, state);
  }

  policy(onChange: (policy: string) => void): Unsubscribe {
    return this.first().transport.policy(onChange);
  }

  setPolicy(policy: string): Promise<void> {
    return this.first().transport.setPolicy(policy);
  }

  setup(threadId: string, onChange: (setup: Partial<ChatSetup>) => void): Unsubscribe {
    const { source, local } = this.owner(threadId);

    return source.transport.setup(local, onChange);
  }

  setConfig(threadId: string, config: string, value: string): Promise<void> {
    const { source, local } = this.owner(threadId);

    return source.transport.setConfig(local, config, value);
  }

  setMode(threadId: string, mode: string): Promise<void> {
    const { source, local } = this.owner(threadId);

    return source.transport.setMode(local, mode);
  }

  upgrade(threadId: string): Promise<void> {
    const { source, local } = this.owner(threadId);

    return source.transport.upgrade(local);
  }

  setFace(threadId: string, look: FeegoLook): Promise<void> {
    const { source, local } = this.owner(threadId);

    return source.transport.setFace(local, look);
  }

  private async routineOwner(threadId: string, project: string): Promise<{ source: Source; local: string } | null> {
    if (threadId.includes(SEPARATOR) && !isAway(threadId)) {
      return this.owner(threadId);
    }

    const source = await this.holding(project);

    return source && { source, local: threadId };
  }

  private async holding(project: string): Promise<Source | null> {
    const named = this.sources.find((candidate) => candidate.project === project);
    if (named) {
      return named;
    }

    for (const source of this.sources.filter((candidate) => !candidate.project)) {
      const threads = await within(this.timeoutMs, source.transport.listThreads()).catch(() => []);
      if (threads.some((thread) => !isAway(thread.id) && thread.project === project)) {
        return source;
      }
    }

    return null;
  }

  async routines(threadId: string, project = ''): Promise<Routine[]> {
    const owned = await this.routineOwner(threadId, project);

    return owned ? owned.source.transport.routines(owned.local) : [];
  }

  async setRoutine(threadId: string, routineId: string, enabled: boolean, project = ''): Promise<Routine[]> {
    const owned = await this.routineOwner(threadId, project);
    if (!owned) {
      throw new Error(AWAY_NOTICE);
    }

    return owned.source.transport.setRoutine(owned.local, routineId, enabled);
  }

  switchAgent(threadId: string, target: StartTarget): Promise<void> {
    const { source, local } = this.owner(threadId);

    return source.transport.switchAgent(local, target);
  }

  watchProposals(moved: () => void): Unsubscribe {
    const stops = this.sources.map((source) => source.transport.watchProposals?.(moved));

    return () => stops.forEach((stop) => stop?.());
  }

  async mark(ids: string[], mark: InboxMark): Promise<void> {
    await Promise.all(
      this.sources.map((source) => {
        const own = ids.filter((id) => id.startsWith(join(source.id, ''))).map((id) => this.owner(id).local);

        return own.length > 0 ? source.transport.mark?.(own, mark) : undefined;
      })
    );
  }

  async proposals(): Promise<Proposal[]> {
    const settled = await Promise.allSettled(this.sources.map((source) => within(this.timeoutMs, source.transport.proposals().then((rows) => rows.map((proposal) => ({ ...proposal, id: join(source.id, proposal.id), chat: proposal.chat ? join(source.id, proposal.chat) : null, project: projectOf(source, proposal.project), ...(source.reachable === false ? { away: source.label } : {}) }))))));
    settled.forEach((result, at) => result.status === 'fulfilled' && this.lastCards.set(this.sources[at].id, result.value));
    const rows = settled.flatMap((result, at) => (result.status === 'fulfilled' ? result.value : (this.lastCards.get(this.sources[at].id) ?? []).map((card) => ({ ...card, away: this.sources[at].label }))));
    const failed = settled.find((result): result is PromiseRejectedResult => result.status === 'rejected');
    if (failed && settled.every((result) => result.status === 'rejected') && rows.length === 0) {
      throw failed.reason;
    }

    return rows;
  }

  answer(threadId: string, permissionId: string, optionId: string | null): Promise<void> {
    const { source, local } = this.owner(threadId);

    return source.transport.answer(local, permissionId, optionId);
  }

  stop(threadId: string): Promise<void> {
    const { source, local } = this.owner(threadId);

    return source.transport.stop(local);
  }

  unqueue(threadId: string, queuedId: string): Promise<void> {
    const { source, local } = this.owner(threadId);

    return source.transport.unqueue(local, queuedId);
  }

  retry(threadId: string): Promise<void> {
    const { source, local } = this.owner(threadId);

    return source.transport.retry(local);
  }

  rename(threadId: string, title: string): Promise<void> {
    const { source, local } = this.owner(threadId);

    return source.transport.rename(local, title);
  }

  remove(threadId: string): Promise<void> {
    const { source, local } = this.owner(threadId);

    return source.transport.remove(local);
  }

  detail(onChange: (level: string) => void): Unsubscribe {
    const stops = this.sources.map((source) => source.transport.detail(onChange));

    return () => stops.forEach((stop) => stop());
  }

  async setDetail(level: string): Promise<void> {
    await Promise.all(this.sources.map((source) => source.transport.setDetail(level)));
  }

  async history(threadId: string): Promise<Item[]> {
    const { source, local } = this.owner(threadId);
    const items = await source.transport.history(local);

    return items.map((item) => (item.kind === ItemKind.Peer && item.from.chat !== null ? { ...item, from: { ...item.from, chat: join(source.id, item.from.chat) } } : item));
  }

  watch(threadId: string, onEvent: (event: ThreadEvent) => void): Unsubscribe {
    const { source, local } = this.owner(threadId);

    return source.transport.watch(local, onEvent);
  }

  async image(threadId: string, ref: ImageRef): Promise<{ uri: string }> {
    const { source, local } = this.owner(threadId);

    return source.transport.image(local, ref);
  }

  async send(threadId: string, text: string, attach?: Attach): Promise<void> {
    const { source, local } = this.owner(threadId);

    return source.transport.send(local, text, attach);
  }

  takeBack(threadId: string): void {
    const { source, local } = this.owner(threadId);

    source.transport.takeBack?.(local);
  }

  editQueued(threadId: string, queuedId: string, text: string): Promise<void> {
    const { source, local } = this.owner(threadId);

    return source.transport.editQueued(local, queuedId, text);
  }

  subagents(onChange: (rows: Subagent[]) => void): Unsubscribe {
    const stops = this.sources.map((source) => source.transport.subagents((rows) => onChange(rows.map((row) => ({ ...row, chat: join(source.id, row.chat) })))));

    return () => stops.forEach((stop) => stop());
  }

  runs(onChange: (rows: Run[]) => void): Unsubscribe {
    const latest = new Map<string, Run[]>();
    const stops = this.sources.map((source) =>
      source.transport.runs((rows) => {
        latest.set(source.id, rows.map((row) => ({ ...row, id: join(source.id, row.id), chat: row.chat ? join(source.id, row.chat) : null })));
        onChange([...latest.values()].flat());
      })
    );

    return () => stops.forEach((stop) => stop());
  }

  applyRun(runId: string): Promise<void> {
    const { source, local } = this.owner(runId);

    return source.transport.applyRun(local);
  }

  discardRun(runId: string): Promise<void> {
    const { source, local } = this.owner(runId);

    return source.transport.discardRun(local);
  }

  files(query: string): Promise<string[]> {
    return this.first().transport.files(query);
  }

  boards(): Promise<BoardRef[]> {
    return this.first().transport.boards();
  }

  sessions(): Promise<Session[]> {
    return this.first().transport.sessions();
  }

  async importSession(session: Session, picked: string | null = null): Promise<Imported> {
    const source = this.first();
    const result = await source.transport.importSession(session, picked);

    return 'chat' in result ? { chat: join(source.id, result.chat) } : result;
  }

  async decide(proposalId: string, verdict: Verdict, say?: string): Promise<void> {
    const { source, local } = this.owner(proposalId);

    return source.transport.decide(local, verdict, say);
  }

  async file(threadId: string, path: string, line?: number): Promise<FileView> {
    const { source, local } = this.owner(threadId);

    return source.transport.file(local, path, line);
  }

  async showOnComputer(threadId: string, path: string, line?: number): Promise<void> {
    const { source, local } = this.owner(threadId);

    return source.transport.showOnComputer(local, path, line);
  }

  reviews(threadId: string, onChange: (sets: DirectionSet[]) => void): Unsubscribe {
    const { source, local } = this.owner(threadId);

    return source.transport.reviews(local, (sets) => onChange(sets.map((set) => ({ ...set, chat: threadId, directions: set.directions.map((one) => ({ ...one, id: join(source.id, one.id), chat: threadId, project: projectOf(source, one.project) })) }))));
  }

  async undo(proposalId: string): Promise<void> {
    const { source, local } = this.owner(proposalId);

    return source.transport.undo(local);
  }

  async versions(threadId: string): Promise<Versions> {
    const { source, local } = this.owner(threadId);

    return source.transport.versions(local);
  }

  async restore(threadId: string, ref: string): Promise<Restored> {
    const { source, local } = this.owner(threadId);

    return source.transport.restore(local, ref);
  }

  async comments(threadId: string): Promise<Comments> {
    const { source, local } = this.owner(threadId);

    return source.transport.comments(local);
  }

  async answerComment(threadId: string, comment: Comment, text: string): Promise<Comments> {
    const { source, local } = this.owner(threadId);

    return source.transport.answerComment(local, comment, text);
  }

  async pictures(proposalId: string): Promise<Pictures> {
    const { source, local } = this.owner(proposalId);

    return source.transport.pictures(local);
  }
}
