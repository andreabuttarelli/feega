import type { FeegoLook } from '../../../packages/faces/src';
import type { Run } from '../state/runs';
import { isBrief, newAskOf } from './move-chat';
import { isTrail, type Leg, type Trails } from './trails';
import { EventKind, type InboxMark, ItemKind, type AdoptItem, type AgentState, type Attach, type BoardRef, type ChatSetup, type Comment, type Comments, type DirectionSet, type FileView, type ImageRef, type Imported, type Item, type Pictures, type Proposal, type Rail, type Restored, type Roster, type Route, type Routine, type Session, type StartTarget, type Subagent, type Thread, type ThreadEvent, type Transport, type Unsubscribe, type Verdict, type Versions } from './types';

const withoutRecord = <T extends { text: string }>(said: T): T[] => {
  if (!isBrief(said.text)) {
    return [said];
  }

  const ask = newAskOf(said.text);

  return ask === null ? [] : [{ ...said, text: ask }];
};

const PASSING = new Set([EventKind.Working, EventKind.Finished, EventKind.Queue, EventKind.Held, EventKind.TakenBack, EventKind.Refused]);

enum Entry {
  Opened = 'opened',
  Moved = 'moved'
}

export class TrailTransport implements Transport {
  constructor(private inner: Transport, private trails: Trails) {}

  get route(): Route {
    return this.inner.route;
  }

  private lastId(id: string): string {
    if (!isTrail(id)) {
      return id;
    }

    const trail = this.trails.of(id);
    if (!trail) {
      return id;
    }

    return trail.legs[trail.legs.length - 1].chat;
  }

  private chatId(chat: string): string {
    return this.trails.holding(chat)?.id ?? chat;
  }

  private async readEarlier(chat: string): Promise<Item[]> {
    try {
      return await this.inner.history(chat);
    } catch {
      try {
        return (await this.inner.kept?.(chat)) ?? [];
      } catch {
        return [];
      }
    }
  }

  private async keepLegs(id: string, left: Leg[]): Promise<void> {
    await this.trails.begin(id, left[0]);

    for (const leg of left.slice(1)) {
      await this.trails.move(id, leg);
    }
  }

  async listThreads(): Promise<Thread[]> {
    return this.shown(await this.inner.listThreads());
  }

  watchThreads(listener: (list: { threads: Thread[]; rail: Rail | null }) => void): Unsubscribe {
    const stop = this.inner.watchThreads?.(({ threads, rail }) => listener({ threads: this.shown(threads), rail: rail && this.moved(rail) }));

    return stop ?? (() => undefined);
  }

  private moved({ groups, pins }: Rail): Rail {
    return { groups: groups.map((group) => ({ ...group, chats: group.chats.map((chat) => this.chatId(chat)) })), pins: pins.map((pin) => this.chatId(pin)) };
  }

  private shown(rows: Thread[]): Thread[] {
    const byChat = new Map(rows.map((row) => [row.id, row]));
    const hidden = new Set<string>();
    const chosen = new Map<string, string>();
    const titles = new Map(this.trails.all().map((trail) => [trail.id, byChat.get(trail.legs[0].chat)?.title]));

    for (const trail of this.trails.all()) {
      for (const leg of trail.legs) {
        hidden.add(leg.chat);
      }

      for (let i = trail.legs.length - 1; i >= 0; i -= 1) {
        const chat = trail.legs[i].chat;
        if (byChat.has(chat)) {
          chosen.set(chat, trail.id);
          break;
        }
      }
    }

    const result: Thread[] = [];

    for (const row of rows) {
      const parent = row.parent ? this.chatId(row.parent) : row.parent;
      const trailId = chosen.get(row.id);

      if (trailId) {
        result.push({ ...row, id: trailId, title: titles.get(trailId) ?? row.title, parent });
        continue;
      }

      if (hidden.has(row.id)) {
        continue;
      }

      result.push({ ...row, parent });
    }

    return result;
  }

  async history(threadId: string): Promise<Item[]> {
    if (!isTrail(threadId)) {
      return this.inner.history(threadId);
    }

    const trail = this.trails.of(threadId);
    if (!trail) {
      return this.inner.history(threadId);
    }

    const lastIndex = trail.legs.length - 1;
    const chunks = await Promise.all(
      trail.legs.map((leg, index) => (index < lastIndex ? this.readEarlier(leg.chat) : this.inner.history(leg.chat)))
    );

    return this.join(trail.legs, chunks);
  }

  private join(legs: Leg[], chunks: Item[][]): Item[] {
    return chunks.flatMap((chunk, index) => [
      ...(index > 0 ? [{ kind: ItemKind.Moved as const, project: legs[index].project }] : []),
      ...chunk.flatMap((item): Item[] => (item.kind === ItemKind.User ? withoutRecord(item) : [item]))
    ]);
  }

  watch(threadId: string, onEvent: (event: ThreadEvent) => void): Unsubscribe {
    if (!isTrail(threadId)) {
      return this.inner.watch(threadId, onEvent);
    }

    const trail = this.trails.of(threadId);
    if (!trail) {
      return this.inner.watch(threadId, onEvent);
    }

    let stopped = false;
    let current = trail.legs[trail.legs.length - 1].chat;

    const follow = (legs: Leg[], entry: Entry): Unsubscribe => {
      const chat = legs[legs.length - 1].chat;
      let earlier: Item[][] | null = legs.length === 1 ? [] : null;
      let held: ThreadEvent[] = [];

      const pass = (event: ThreadEvent): void => {
        if (stopped || current !== chat || earlier === null) {
          return;
        }

        if (event.kind === EventKind.Said) {
          withoutRecord(event).forEach(onEvent);

          return;
        }

        onEvent(event.kind === EventKind.Mirrored ? { ...event, items: this.join(legs, [...earlier, event.items]) } : event);
      };

      const stop = this.inner.watch(chat, (event) => (earlier === null ? void held.push(event) : pass(event)));

      if (earlier === null) {
        const catchUp = async (): Promise<void> => {
          const before = await Promise.all(legs.slice(0, -1).map((leg) => this.readEarlier(leg.chat)));
          const moved = entry === Entry.Moved;
          const running = moved && (await this.inner.listThreads().catch(() => [])).some((row) => row.id === chat && row.running);
          const now = moved ? await this.inner.history(chat).catch(() => null) : null;
          earlier = before;
          moved && pass({ kind: EventKind.Mirrored, items: now ?? [] });
          moved && pass({ kind: EventKind.Working, working: running });
          const queued = held.filter((event) => !now?.length || PASSING.has(event.kind));
          held = [];
          queued.forEach(pass);
        };

        void catchUp();
      }

      return stop;
    };

    let stopInner = follow(trail.legs, Entry.Opened);

    const stopTrail = this.trails.watch(() => {
      const legs = this.trails.of(threadId)?.legs;
      const next = legs?.[legs.length - 1].chat;
      if (stopped || !legs || !next || next === current) {
        return;
      }

      const previous = stopInner;
      current = next;
      stopInner = follow(legs, Entry.Moved);
      previous();
    });

    return () => {
      stopped = true;
      stopTrail();
      stopInner();
    };
  }

  async remove(threadId: string): Promise<void> {
    if (!isTrail(threadId)) {
      return this.inner.remove(threadId);
    }

    const trail = this.trails.of(threadId);
    if (!trail) {
      return this.inner.remove(threadId);
    }

    const left = [...trail.legs];

    while (left.length > 0) {
      try {
        await this.inner.remove(left[0].chat);
        left.shift();
      } catch (error) {
        if (left.length < trail.legs.length) {
          await this.keepLegs(threadId, left);
        }

        throw error;
      }
    }

    await this.trails.forget(threadId);
  }

  watchProposals(moved: () => void): Unsubscribe {
    return this.inner.watchProposals?.(moved) ?? (() => undefined);
  }

  async mark(ids: string[], mark: InboxMark): Promise<void> {
    await this.inner.mark?.(ids, mark);
  }

  async proposals(): Promise<Proposal[]> {
    const rows = await this.inner.proposals();

    return rows.map((row) => ({
      ...row,
      chat: row.chat ? this.chatId(row.chat) : null
    }));
  }

  reviews(threadId: string, onChange: (sets: DirectionSet[]) => void): Unsubscribe {
    return this.inner.reviews(this.lastId(threadId), (sets) => {
      onChange(
        sets.map((set) => ({
          ...set,
          chat: set.chat ? this.chatId(set.chat) : null,
          directions: set.directions.map((one) => ({
            ...one,
            chat: one.chat ? this.chatId(one.chat) : null
          }))
        }))
      );
    });
  }

  subagents(onChange: (rows: Subagent[]) => void): Unsubscribe {
    return this.inner.subagents((rows) => {
      onChange(rows.map((row) => ({ ...row, chat: this.chatId(row.chat) })));
    });
  }

  runs(onChange: (rows: Run[]) => void): Unsubscribe {
    return this.inner.runs((rows) => {
      onChange(rows.map((row) => ({ ...row, chat: row.chat ? this.chatId(row.chat) : null })));
    });
  }

  async importSession(session: Session, picked?: string | null): Promise<Imported> {
    const result = await this.inner.importSession(session, picked);

    return 'chat' in result ? { chat: this.chatId(result.chat) } : result;
  }

  async image(threadId: string, ref: ImageRef): Promise<{ uri: string }> {
    const earlier = this.trails.of(threadId)?.legs.slice(0, -1).reverse() ?? [];

    return earlier.reduce(
      (found, leg) => found.catch(() => this.inner.image(leg.chat, ref)),
      this.inner.image(this.lastId(threadId), ref)
    );
  }

  file(threadId: string, path: string, line?: number): Promise<FileView> {
    return this.inner.file(this.lastId(threadId), path, line);
  }

  versions(threadId: string): Promise<Versions> {
    return this.inner.versions(this.lastId(threadId));
  }

  restore(threadId: string, ref: string): Promise<Restored> {
    return this.inner.restore(this.lastId(threadId), ref);
  }

  kept(threadId: string): Promise<Item[]> {
    return this.inner.kept?.(this.lastId(threadId)) ?? Promise.resolve([]);
  }

  setFace(threadId: string, look: FeegoLook): Promise<void> {
    return this.inner.setFace(this.lastId(threadId), look);
  }

  routines(threadId: string, project?: string): Promise<Routine[]> {
    return this.inner.routines(this.lastId(threadId), project);
  }

  setRoutine(threadId: string, routineId: string, enabled: boolean, project?: string): Promise<Routine[]> {
    return this.inner.setRoutine(this.lastId(threadId), routineId, enabled, project);
  }

  send(threadId: string, text: string, attach?: Attach): Promise<void> {
    return this.inner.send(this.lastId(threadId), text, attach);
  }

  start(text: string, target?: StartTarget, attach?: Attach): Promise<string> {
    return this.inner.start(text, target, attach);
  }

  adopt(agent: string, items: AdoptItem[], chat?: string): Promise<string> {
    if (!this.inner.adopt) {
      return Promise.reject(new Error('Not supported.'));
    }

    return this.inner.adopt(agent, items, chat);
  }

  decide(proposalId: string, verdict: Verdict, say?: string): Promise<void> {
    return this.inner.decide(proposalId, verdict, say);
  }

  undo(proposalId: string): Promise<void> {
    return this.inner.undo(proposalId);
  }

  pictures(proposalId: string): Promise<Pictures> {
    return this.inner.pictures(proposalId);
  }

  comments(threadId: string): Promise<Comments> {
    return this.inner.comments(this.lastId(threadId));
  }

  answerComment(threadId: string, comment: Comment, text: string): Promise<Comments> {
    return this.inner.answerComment(this.lastId(threadId), comment, text);
  }

  showOnComputer(threadId: string, path: string, line?: number): Promise<void> {
    return this.inner.showOnComputer(this.lastId(threadId), path, line);
  }

  answer(threadId: string, permissionId: string, optionId: string | null): Promise<void> {
    return this.inner.answer(this.lastId(threadId), permissionId, optionId);
  }

  stop(threadId: string): Promise<void> {
    return this.inner.stop(this.lastId(threadId));
  }

  unqueue(threadId: string, queuedId: string): Promise<void> {
    return this.inner.unqueue(this.lastId(threadId), queuedId);
  }

  takeBack(threadId: string): void {
    this.inner.takeBack?.(this.lastId(threadId));
  }

  editQueued(threadId: string, queuedId: string, text: string): Promise<void> {
    return this.inner.editQueued(this.lastId(threadId), queuedId, text);
  }

  applyRun(runId: string): Promise<void> {
    return this.inner.applyRun(runId);
  }

  discardRun(runId: string): Promise<void> {
    return this.inner.discardRun(runId);
  }

  files(query: string): Promise<string[]> {
    return this.inner.files(query);
  }

  boards(): Promise<BoardRef[]> {
    return this.inner.boards();
  }

  sessions(): Promise<Session[]> {
    return this.inner.sessions();
  }

  older(threadId: string): void {
    this.inner.older?.(this.lastId(threadId));
  }

  retry(threadId: string): Promise<void> {
    return this.inner.retry(this.lastId(threadId));
  }

  rename(threadId: string, title: string): Promise<void> {
    return this.inner.rename(this.lastId(threadId), title);
  }

  detail(onChange: (level: string) => void): Unsubscribe {
    return this.inner.detail(onChange);
  }

  setDetail(level: string): Promise<void> {
    return this.inner.setDetail(level);
  }

  roster(): Promise<Roster> {
    return this.inner.roster();
  }

  setAgentState(slug: string, state: AgentState): Promise<void> {
    return this.inner.setAgentState(slug, state);
  }

  policy(onChange: (policy: string) => void): Unsubscribe {
    return this.inner.policy(onChange);
  }

  setPolicy(policy: string): Promise<void> {
    return this.inner.setPolicy(policy);
  }

  setup(threadId: string, onChange: (setup: Partial<ChatSetup>) => void): Unsubscribe {
    return this.inner.setup(this.lastId(threadId), onChange);
  }

  setConfig(threadId: string, config: string, value: string): Promise<void> {
    return this.inner.setConfig(this.lastId(threadId), config, value);
  }

  setMode(threadId: string, mode: string): Promise<void> {
    return this.inner.setMode(this.lastId(threadId), mode);
  }

  upgrade(threadId: string): Promise<void> {
    return this.inner.upgrade(this.lastId(threadId));
  }

  switchAgent(threadId: string, target: StartTarget): Promise<void> {
    return this.inner.switchAgent(this.lastId(threadId), target);
  }
}
