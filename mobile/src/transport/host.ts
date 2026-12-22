import type { Outbox } from './outbox';
import { EventKind, type Diff, ItemKind, PeerKind, ProposalState, Route, ToolState, Verdict, type Attach, type BoardRef, type Imported, type Item, type PeerFrom, type PermissionOption, type PlanEntry, type Proposal, type Queued, type Session, type SessionSource, type Subagent, type Thread, type ThreadEvent, type ToolStep, type Transport, type Unsubscribe } from './types';

type Wire = { kind: string; [key: string]: any };

export interface HostLink {
  send(message: Wire): void;
  listen(handle: (message: Wire) => void): Unsubscribe;
  closed(handle: () => void): Unsubscribe;
  acks?: boolean;
  close?: () => void;
}

const LINK_LOST = 'The connection to the computer was lost.';
const REDO_UNSUPPORTED = 'Redo needs the host to accept it: the editor protocol has no redo message yet.';

const TOOL_STATE: Record<string, ToolState> = {
  pending: ToolState.Running,
  running: ToolState.Running,
  done: ToolState.Done,
  failed: ToolState.Failed
};

const PROPOSAL_STATE: Record<string, ProposalState> = {
  ready: ProposalState.Ready,
  accepted: ProposalState.Accepted,
  discarded: ProposalState.Discarded,
  failed: ProposalState.Discarded
};

const diffsOf = (diffs: Wire[] | undefined): Diff[] => (diffs ?? []).map((diff) => ({ path: diff.path, before: diff.before ?? null, after: diff.after }));

const stepOf = (tool: Wire): ToolStep => ({
  id: tool.id,
  title: tool.title,
  state: TOOL_STATE[tool.status] ?? ToolState.Running,
  kind: tool.kind ?? 'other',
  diffs: diffsOf(tool.diffs),
  command: tool.command ?? null,
  parent: tool.parent ?? null
});

const planOf = (entries: Wire[]): PlanEntry[] => entries.map((entry) => ({ content: entry.content, status: entry.status }));

const PEER_KIND: Record<string, PeerKind> = { message: PeerKind.Message, reply: PeerKind.Reply };

const fromOf = (from: Wire): PeerFrom => ({ slug: from.slug, name: from.name, provider: from.provider, chat: from.chat ?? null });

const optionsOf = (options: Wire[]): PermissionOption[] => options.map((option) => ({ id: option.id, name: option.name, allows: option.allows }));

const queueOf = (queue: Wire[]): Queued[] => queue.map((row) => ({ id: row.id, text: row.text, atNextStep: row.atNextStep }));

const ITEM: Record<string, (item: Wire) => Item | null> = {
  user: (item) => ({ kind: ItemKind.User, text: item.text }),
  agent: (item) => ({ kind: ItemKind.Agent, text: item.text }),
  tool: (item) => ({ kind: ItemKind.Tool, tool: stepOf(item.tool) }),
  permission: (item) => ({ kind: ItemKind.Permission, id: item.id, title: item.tool.title, options: optionsOf(item.options), diffs: diffsOf(item.tool.diffs) }),
  thought: (item) => ({ kind: ItemKind.Thought, text: item.text }),
  plan: (item) => ({ kind: ItemKind.Plan, entries: planOf(item.entries) }),
  peer: (item) => ({ kind: ItemKind.Peer, from: fromOf(item.from), peer: PEER_KIND[item.peer] ?? PeerKind.Message, text: item.text }),
  error: (item) => ({ kind: ItemKind.Error, text: item.text }),
  note: (item) => ({ kind: ItemKind.Note, text: item.text })
};

const EVENT: Record<string, (event: Wire) => ThreadEvent | null> = {
  text: (event) => ({ kind: EventKind.Delta, text: event.text }),
  thought: (event) => ({ kind: EventKind.Thinking, text: event.text }),
  plan: (event) => ({ kind: EventKind.Planned, entries: planOf(event.entries) }),
  tool: (event) => ({ kind: EventKind.Tool, tool: stepOf(event.tool) }),
  permission: (event) => ({ kind: EventKind.Permission, id: event.id, title: event.tool.title, options: optionsOf(event.options), diffs: diffsOf(event.tool.diffs) }),
  notice: (event) => ({ kind: EventKind.Notice, text: event.text }),
  done: () => ({ kind: EventKind.Finished }),
  failed: (event) => ({ kind: EventKind.Failed, text: event.reason })
};

const REQUEST_PREFIX = 'phone-';
let requested = 0;

const subagentsOf = (rows: Wire[]): Subagent[] => rows.map((row) => ({ id: row.id, chat: row.chat, name: row.name, startedAt: row.startedAt, status: row.status }));

const boardsOf = (rows: Wire[]): BoardRef[] =>
  rows.map((board) => ({ id: board.id, title: board.title, items: (board.items ?? []).map((item: Wire) => ({ id: item.id, kind: item.kind, name: item.name, content: typeof item.content === 'string' ? item.content.slice(0, ITEM_CONTENT_KEPT) : '', x: item.x, y: item.y, w: item.w, h: item.h })) }));

const sessionsOf = (rows: Wire[]): Session[] => rows.map((row) => ({ source: row.source as SessionSource, id: row.id, title: row.title, at: row.at, count: row.count, agent: row.agent }));

const ITEM_CONTENT_KEPT = 200;
const BOARD_LIST = { op: 'list' };

const nextRequest = (): string => `${REQUEST_PREFIX}${++requested}`;

const projectOf = (cwd: string | undefined): string => cwd?.split('/').filter(Boolean).at(-1) ?? '';

const BUSY = 'busy';
const CHAT_DETAIL_KEY = 'feegaInspect.chatDetail';
const DEFAULT_AGENT = 'claude';

const STATE_EVENTS: Record<string, (message: Wire) => ThreadEvent[]> = {
  'ai-event': (message) => {
    const event = EVENT[message.event.kind]?.(message.event);

    return event ? [event] : [];
  },
  'ai-state': (message) => [{ kind: EventKind.Working, working: message.state === BUSY }],
  'ai-queue': (message) => [{ kind: EventKind.Queue, queue: queueOf(message.queue) }],
  'ai-chat': (message) => [{ kind: EventKind.Working, working: message.state === BUSY }, { kind: EventKind.Queue, queue: queueOf(message.queue ?? []) }]
};

const proposalOf = (row: Wire): Proposal => ({
  id: row.id,
  agent: row.agent,
  title: row.line,
  route: row.route,
  summary: row.line,
  paths: [],
  pr: null,
  note: null,
  state: PROPOSAL_STATE[row.state] ?? ProposalState.Ready,
  beforeUrl: '',
  afterUrl: '',
  project: row.project
});

export class HostTransport implements Transport {
  private lost = false;
  private pending = new Set<() => void>();

  constructor(
    private link: HostLink,
    readonly route: Route = Route.Host,
    private outbox: Outbox | null = null
  ) {
    link.closed(() => {
      this.lost = true;
      this.pending.forEach((fail) => fail());
    });

    if (link.acks && outbox) {
      link.listen((message) => message.kind === 'phone-ack' && outbox.ack(String(message.cid)));
      outbox.waiting().forEach((entry) => link.send({ ...entry.message, cid: entry.cid }));
    }
  }

  closed(handle: () => void): Unsubscribe {
    return this.link.closed(handle);
  }

  leave(): void {
    this.link.send({ kind: 'phone-unpair' });
  }

  private ask<T>(request: Wire, answer: (message: Wire) => T | undefined): Promise<T> {
    return new Promise((resolve, reject) => {
      if (this.lost) {
        reject(new Error(LINK_LOST));
        return;
      }

      const fail = () => (stop(), reject(new Error(LINK_LOST)));
      const stop = this.link.listen((message) => {
        const value = answer(message);
        if (value === undefined) {
          return;
        }

        stop();
        this.pending.delete(fail);
        resolve(value);
      });
      this.pending.add(fail);
      this.link.send(request);
    });
  }

  listThreads(): Promise<Thread[]> {
    return this.ask({ kind: 'ai-list' }, (message) =>
      message.kind !== 'ai-chats'
        ? undefined
        : message.chats.map((chat: Wire) => ({ id: chat.id, agent: chat.agent, title: chat.title, last: chat.last ?? '', updatedAt: chat.updatedAt, running: chat.running, project: projectOf(chat.cwd), parent: chat.parent ?? null, waiting: chat.waiting ?? false, queued: chat.queued ?? 0, cwd: chat.cwd ?? '' }))
    );
  }

  history(threadId: string): Promise<Item[]> {
    const request = nextRequest();

    return this.ask({ kind: 'ai-open', chat: threadId, request }, (message) =>
      message.kind !== 'ai-chat' || message.request !== request ? undefined : message.items.flatMap((item: Wire) => ITEM[item.kind]?.(item) ?? [])
    );
  }

  watch(threadId: string, onEvent: (event: ThreadEvent) => void): Unsubscribe {
    return this.link.listen((message) => {
      if (message.chat !== threadId) {
        return;
      }

      STATE_EVENTS[message.kind]?.(message).forEach(onEvent);
    });
  }

  async send(threadId: string, text: string, attach?: Attach): Promise<void> {
    const message = { kind: 'ai-send', text, context: attach?.context ?? null, images: [], chat: threadId, ...(attach?.files.length && { files: attach.files }) };
    if (!this.link.acks || !this.outbox) {
      this.link.send(message);

      return;
    }

    const entry = this.outbox.add(message);
    this.lost || this.link.send({ ...entry.message, cid: entry.cid });
  }

  async answer(threadId: string, permissionId: string, optionId: string | null): Promise<void> {
    this.link.send({ kind: 'ai-answer', id: permissionId, optionId, chat: threadId });
  }

  async stop(threadId: string): Promise<void> {
    this.link.send({ kind: 'ai-cancel', chat: threadId });
  }

  async unqueue(threadId: string, queuedId: string): Promise<void> {
    this.link.send({ kind: 'ai-queue-remove', id: queuedId, chat: threadId });
  }

  async editQueued(threadId: string, queuedId: string, text: string): Promise<void> {
    this.link.send({ kind: 'ai-queue-edit', id: queuedId, text, chat: threadId });
  }

  subagents(onChange: (rows: Subagent[]) => void): Unsubscribe {
    return this.link.listen((message) => message.kind === 'subagents' && onChange(subagentsOf(message.subagents ?? [])));
  }

  files(query: string): Promise<string[]> {
    const request = nextRequest();

    return this.ask({ kind: 'files-find', query, request }, (message) => (message.kind === 'files-found' && message.request === request ? message.files : undefined));
  }

  boards(): Promise<BoardRef[]> {
    const id = ++requested;

    return this.ask({ kind: 'boards', id, ask: BOARD_LIST }, (message) => (message.kind === 'boards-reply' && message.id === id ? (message.ok ? boardsOf(message.boards ?? []) : []) : undefined));
  }

  sessions(): Promise<Session[]> {
    return this.ask({ kind: 'import-list' }, (message) => (message.kind === 'import-sessions' ? sessionsOf(message.rows) : undefined));
  }

  importSession(session: Session): Promise<Imported> {
    const request = nextRequest();

    return this.ask({ kind: 'import-session', source: session.source, id: session.id, picked: null, request }, (message): Imported | undefined => {
      if (message.kind === 'import-result' && message.error) {
        return { error: message.error };
      }

      return message.kind === 'ai-chat' && message.request === request && message.chat ? { chat: message.chat } : undefined;
    });
  }

  async retry(threadId: string): Promise<void> {
    this.link.send({ kind: 'ai-retry', chat: threadId });
  }

  detail(onChange: (level: string) => void): Unsubscribe {
    const stop = this.link.listen((message) => message.kind === 'settings' && onChange(String(message.values?.[CHAT_DETAIL_KEY])));
    this.link.send({ kind: 'settings-ask' });

    return stop;
  }

  async setDetail(level: string): Promise<void> {
    this.link.send({ kind: 'setting', key: CHAT_DETAIL_KEY, value: level });
  }

  start(text: string, attach?: Attach): Promise<string> {
    return this.ask({ kind: 'ai-send', text, context: attach?.context ?? null, images: [], run: DEFAULT_AGENT, ...(attach?.files.length && { files: attach.files }) }, (message) => (message.kind === 'ai-chat' && message.chat ? message.chat : undefined));
  }

  proposals(): Promise<Proposal[]> {
    return this.ask({ kind: 'proposals-list' }, (message) => (message.kind === 'proposals' ? message.proposals.map(proposalOf) : undefined));
  }

  async decide(proposalId: string, verdict: Verdict): Promise<void> {
    if (verdict === Verdict.Redo) {
      throw new Error(REDO_UNSUPPORTED);
    }

    this.link.send({ kind: verdict === Verdict.Accept ? 'proposal-accept' : 'proposal-discard', id: proposalId });
  }
}
