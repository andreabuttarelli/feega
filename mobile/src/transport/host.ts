import { applyChange, applyChanges, PHONE_REQUEST_PREFIX, type Mirror } from '../../../packages/chat-mirror/src';
import type { Usage } from '../state/usage';
import { Outcome, runsOfWire, settledOf, type Run, type Settled } from '../state/runs';
import { sendMessage } from './send-message';
import { cardOfNote, cardOfProposal, cardOfRun, directionSets, messagesFor, reviewableRuns } from './deck';
import { fileViewOf } from './file-reply';
import type { Outbox } from './outbox';
import { EARLIER_KIND } from '../../../packages/share-protocol/src/phone-diet';
import { peopleIn } from './chat-people';
import type { FeegoLook, NamedChat } from '../../../packages/faces/src';
import { NO_PROJECT, EventKind, type AdoptItem, type AgentState, type Attach, type BoardRef, type ImageRef, type SentImage, type ChatSetup, type Config, type Diff, type Imported, ItemKind, type Option, PeerKind, CardKind, ProposalState, type Picture, type Pictures, type FileView, type Provider, type Roster, type Routine, Route, type Session, type SessionSource, type StartTarget, type Subagent, type TeamAgent, ToolState, type Upgrade, UpgradePhase, Verdict, type Item, type PeerFrom, type PermissionOption, type PlanEntry, type Proposal, type Queued, type Rail, type RailGroup, type Thread, type ThreadEvent, type ToolStep, InboxMark, type Transport, Unreachable, type Unsubscribe, type Comment, type Comments, type DirectionSet, type Restored, type Version, type Versions } from './types';
import { isAway } from './away';

const UNTITLED = 'New chat';

type Wire = { kind: string; [key: string]: any };

export interface HostLink {
  send(message: Wire): void;
  listen(handle: (message: Wire) => void): Unsubscribe;
  closed(handle: () => void): Unsubscribe;
  acks?: boolean;
  limit?: number;
  close?: () => void;
  watching?: (on: boolean) => void;
}

const LINK_LOST = 'The connection to the computer was lost.';
const TOO_BIG = 'That is too big to send over the internet (the limit is 1 MB). Make it shorter or leave the attachment out.';
const REFUSED = 'message-refused';
const REFUSED_FALLBACK = 'Your computer would not take that.';
const UPDATE_FEEGA = 'Your computer would not do that. Update Feega on it and try again.';
const REFUSED_AS: Record<string, string> = {
  'ai-send': 'Your computer would not take that message. A file or a picture is not allowed, or the text is too long.',
  'ai-queue-edit': 'Your computer would not take that edit.',
  'ai-rename': 'Your computer would not take that name.',
  'ai-delete': 'Your computer would not delete that chat.',
  'files-find': 'Your computer would not run that file search.',
  boards: 'Your computer would not list the boards.',
  'import-list': 'Your computer would not list the conversations.',
  'import-session': 'Your computer would not import that conversation.',
  'proposal-pictures': 'Your computer would not send the pictures of that proposal.',
  'proposal-accept': 'Your computer would not apply that change. It may be decided already.',
  'proposal-discard': 'Your computer would not discard that change. It may be decided already.',
  'proposal-undo': 'Your computer would not undo that.',
  'comment-add': 'Your computer would not send that answer.',
  checkpoints: UPDATE_FEEGA,
  'checkpoint-back': UPDATE_FEEGA,
  comments: UPDATE_FEEGA,
  'phone-file': 'Your computer would not show that file. It is private, or this chat did not name it.',
  'phone-show': 'Your computer would not open that file.',
  'never-again-add': 'Your computer would not save that rule.',
  'ai-switch': 'Your computer would not switch. It is not installed or turned on.',
  'feego-face-set': UPDATE_FEEGA,
  'routines-list': UPDATE_FEEGA,
  'routine-enable': UPDATE_FEEGA
};

const RUNS_WAIT_MS = 4000;
const RUN_WAIT_MS = 30_000;
const PRIVATE = 'private';
const PRIVATE_REASON = 'That file is private. Feega does not show keys or settings files.';

const refusalOf = (reason: string): Error => (reason === NO_ANSWER ? new Unreachable(reason) : new Error(reason));

class PrivateFile extends Error {
  constructor() {
    super(PRIVATE_REASON);
  }
}
const ACCEPT_WAIT_MS = 30_000;
const ADOPT_WAIT_MS = 5000;
const ADOPT_TRIES = 2;

const NOT_KEPT = 'The answer is not in the chat yet.';

enum AdoptEnd {
  Made = 'made',
  Refused = 'refused',
  Silent = 'silent'
}

type Adopted = { end: AdoptEnd.Made; chat: string } | { end: AdoptEnd.Refused } | { end: AdoptEnd.Silent };

const SWITCH_WAIT_MS = 15_000;
const SWITCH_FAILED = 'Nothing was switched. Wait for the reply to end and try again.';
const REVIEW_WAIT_MS = 30_000;
const PICTURES_WAIT_MS = 60_000;
const NOT_SHARED = 'The shared session ended. The answer was not sent.';
const NOT_IN_DECK = 'That card is not in the deck.';
const NO_ANSWER = 'The computer did not answer.';
const NO_PICTURE = 'No picture came back.';
const PNG_URI = 'data:image/png;base64,';
const PICTURE_WAIT_MS = 20_000;
const PICTURE_GONE = 'This picture is not on your computer any more.';
const PICTURE_TOO_BIG_TO_SHOW = 'This picture is too big to show here. Open it on your computer.';

const TOOL_STATE: Record<string, ToolState> = {
  pending: ToolState.Running,
  running: ToolState.Running,
  done: ToolState.Done,
  failed: ToolState.Failed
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

const fromOf = (from: Wire): PeerFrom => ({
  slug: from.slug,
  name: from.name,
  provider: from.provider,
  chat: from.chat ?? null,
  ...(from.face && { face: from.face }),
  ...(from.launched && { launched: from.launched }),
  ...(from.address && { address: from.address })
});

const optionsOf = (options: Wire[]): PermissionOption[] => options.map((option) => ({ id: option.id, name: option.name, allows: option.allows }));

const queueOf = (queue: Wire[]): Queued[] => queue.map((row) => ({ id: row.id, text: row.text, atNextStep: row.atNextStep }));

const imagesOf = (item: Wire): { images?: SentImage[] } => (Array.isArray(item.images) && item.images.length > 0 ? { images: item.images.map((ref: Wire) => ({ hash: ref.hash, mimeType: ref.mimeType })) } : {});

const importedOf = (item: Wire): { imported?: true } => (item.imported === true ? { imported: true } : {});

const USER_EXTRAS = ['origin', 'task', 'connect', 'setup', 'mids'];

const namedBy = (item: Wire): Partial<Extract<Item, { kind: ItemKind.User }>> => Object.fromEntries(USER_EXTRAS.filter((field) => item[field] !== undefined).map((field) => [field, item[field]]));

const ITEM: Record<string, (item: Wire) => Item | null> = {
  user: (item) => ({ kind: ItemKind.User, text: item.text, context: item.context ?? null, ...imagesOf(item), ...importedOf(item), ...namedBy(item) }),
  agent: (item) => ({ kind: ItemKind.Agent, text: item.text, ...importedOf(item) }),
  tool: (item) => ({ kind: ItemKind.Tool, tool: stepOf(item.tool), ...importedOf(item) }),
  permission: (item) => ({ kind: ItemKind.Permission, id: item.id, title: item.tool.title, options: optionsOf(item.options), diffs: diffsOf(item.tool.diffs), ...(item.reason && { reason: item.reason }) }),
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
  permission: (event) => ({ kind: EventKind.Permission, id: event.id, title: event.tool.title, options: optionsOf(event.options), diffs: diffsOf(event.tool.diffs), ...(event.reason && { reason: event.reason }) }),
  notice: (event) => ({ kind: EventKind.Notice, text: event.text }),
  done: () => ({ kind: EventKind.Finished }),
  failed: (event) => ({ kind: EventKind.Failed, text: event.reason })
};

let requested = 0;

const subagentsOf = (rows: Wire[]): Subagent[] => rows.map((row) => ({ id: row.id, chat: row.chat, name: row.name, startedAt: row.startedAt, status: row.status }));

const boardsOf = (rows: Wire[]): BoardRef[] =>
  rows.map((board) => ({ id: board.id, title: board.title, items: (board.items ?? []).map((item: Wire) => ({ id: item.id, kind: item.kind, name: item.name, content: typeof item.content === 'string' ? item.content.slice(0, ITEM_CONTENT_KEPT) : '', x: item.x, y: item.y, w: item.w, h: item.h })) }));

const sessionsOf = (rows: Wire[]): Session[] => rows.map((row) => ({ source: row.source as SessionSource, id: row.id, title: row.title, at: row.at, count: row.count, agent: row.agent }));

const ITEM_CONTENT_KEPT = 200;
const NEEDS_UPDATE = 'Update Feega on your computer to chat without a project, or choose one above.';
const BOARD_LIST = { op: 'list' };

const nextRequest = (): string => `${PHONE_REQUEST_PREFIX}${++requested}`;

const projectOf = (cwd: string | undefined): string => cwd?.split('/').filter(Boolean).at(-1) ?? '';

const valuesOf = (values: Wire[] | undefined): Option[] => (values ?? []).map((value) => ({ id: value.id, name: value.name, description: value.description ?? '', ...(value.group && { group: value.group }), ...(value.credits !== undefined && { credits: value.credits }), ...(value.zeroRetention && { zeroRetention: true as const }), ...(value.popular !== undefined && { popular: value.popular }), ...(value.fresh && { fresh: true as const }) }));

const configsOf = (configs: Wire[] | undefined): Config[] => (configs ?? []).map((config) => ({ id: config.id, name: config.name, category: config.category, current: config.current, values: valuesOf(config.values) }));

const upgradeOf = (upgrade: Wire | undefined): Upgrade => (upgrade ? { phase: upgrade.phase, to: upgrade.to, reason: upgrade.reason } : { phase: UpgradePhase.None });

const routinesOf = (message: Wire): Routine[] | undefined => (message.kind === 'routines' ? (message.routines ?? []) : undefined);

const teamOf = (agent: Wire): TeamAgent => ({ slug: agent.slug, name: agent.name, role: agent.role, provider: agent.provider, face: agent.face, color: agent.color, state: agent.state });

const providerOf = (agent: Wire): Provider => ({ id: agent.id, label: agent.label, installed: agent.installed, install: agent.install, ...(agent.model && { model: agent.model }) });

const versionOf = (row: Wire): Version => ({ ref: row.ref, title: row.title, line: row.line, at: row.at });

const commentOf = (row: Wire): Comment => ({ id: row.id, author: row.authorName, body: row.body, selector: row.selector, file: row.sourceFile, line: row.sourceLine, column: row.sourceCol, parent: row.parentId ?? null, at: Date.parse(row.createdAt), resolved: Boolean(row.resolvedAt) });

const commentsOf = (message: Wire): Comments => ({ enabled: message.enabled === true, comments: (message.comments ?? []).map(commentOf) });

const usageOf = (usage: Wire | null | undefined): Usage | null => (usage ? { used: usage.used, size: usage.size } : null);

const SETUP: Record<string, (message: Wire) => Partial<ChatSetup> | null> = {
  'ai-chat': (message) => ({ ...(typeof message.images === 'boolean' && { images: message.images }), provider: message.agent, configs: configsOf(message.configs), modes: valuesOf(message.modes), mode: message.mode ?? null, upgrade: upgradeOf(message.upgrade), usage: usageOf(message.usage) }),
  'ai-state': (message) => (typeof message.images === 'boolean' ? { images: message.images } : null),
  'ai-upgrade': (message) => ({ upgrade: upgradeOf(message.upgrade) }),
  'ai-event': (message) => {
    if (message.event.kind === 'config') {
      return { configs: configsOf(message.event.options) };
    }

    if (message.event.kind === 'usage') {
      return { usage: usageOf(message.event) };
    }

    return message.event.kind === 'modes' ? { modes: valuesOf(message.event.available), mode: message.event.current } : null;
  }
};

const viewOf = (items: Wire[]): Item[] => items.flatMap((item) => ITEM[item.kind]?.(item) ?? []);

const threadsOf = (message: Wire): Thread[] =>
  peopleIn<Thread & NamedChat>([...(message.draft ? [message.draft] : []), ...message.chats].map((chat: Wire) => ({ createdAt: chat.createdAt, ...(chat.face && { face: chat.face }), ...(chat.name && { name: chat.name }), ...(chat.named && { named: true }), id: chat.id, agent: chat.agent, title: chat.title || UNTITLED, last: chat.last ?? '', updatedAt: chat.updatedAt, running: chat.running, project: chat.free === true ? '' : projectOf(chat.cwd), ...(chat.free === true && { free: true as const }), slug: chat.slug ?? null, parent: chat.parent ?? null, waiting: chat.waiting ?? false, queued: chat.queued ?? 0, cwd: chat.cwd ?? '', ...(chat.reachable === true && { reachable: true }) })));

const railOf = (message: Wire): Rail | null => {
  if (!message.rail) {
    return null;
  }

  return {
    groups: (message.rail.groups ?? []).map((group: Wire): RailGroup => ({ id: group.id, name: group.name ?? null, chats: [...(group.chats ?? [])] })),
    pins: [...(message.rail.pins ?? [])]
  };
};

export type Mirrors = Map<string, Mirror<Wire>>;

const STATUS_EVENTS = new Set(['done']);

const eventsOf = (message: Wire, mirrored: boolean): ThreadEvent[] => {
  if (mirrored && message.kind === 'ai-event' && !STATUS_EVENTS.has(message.event.kind)) {
    return message.local && message.event.kind === 'failed' ? [{ kind: EventKind.Failed, text: message.event.reason, local: true }] : [];
  }

  return STATE_EVENTS[message.kind]?.(message) ?? [];
};

const BUSY = 'busy';
const CHAT_DETAIL_KEY = 'feegaInspect.chatDetail';
const DEFAULT_AGENT = 'claude';

const STATE_EVENTS: Record<string, (message: Wire) => ThreadEvent[]> = {
  'ai-event': (message) => {
    const event = EVENT[message.event.kind]?.(message.event);

    return event ? [event] : [];
  },
  'ai-state': (message) => [{ kind: EventKind.Working, working: message.state === BUSY, ...(message.opening === true && { opening: true }) }],
  'ai-queue': (message) => [{ kind: EventKind.Queue, queue: queueOf(message.queue) }],
  'ai-chat': (message) => [{ kind: EventKind.Working, working: message.state === BUSY }, { kind: EventKind.Queue, queue: queueOf(message.queue ?? []) }]
};

const NO_NOTES: Wire = { kind: 'swipes', cards: [] };

const SHARED_PREFIX: Record<CardKind, string> = { [CardKind.Proposal]: 'proposal:', [CardKind.Run]: 'run:', [CardKind.Note]: '' };

const sharedIdOf = (card: Proposal): string => `${SHARED_PREFIX[card.kind]}${card.id}`;

const INBOX_TEXT: Record<string, (message: Wire) => string> = {
  proposals: (message) => JSON.stringify(message.proposals),
  swipes: (message) => JSON.stringify([message.cards, message.marks]),
  'agent-runs': (message) => JSON.stringify(reviewableRuns(message.runs).map((run) => run.id))
};

export class HostTransport implements Transport {
  private fileCount = 0;
  private lost = false;
  private pending = new Map<(why?: string) => void, string[]>();
  private refusals = new Set<(of: string) => void>();
  private held = new Map<string, string>();
  private asked = new Map<string, number>();
  private askedFor = new Set<string>();
  private watchers = new Set<{ chat: string; onEvent: (event: ThreadEvent) => void }>();

  constructor(
    private link: HostLink,
    readonly route: Route = Route.Host,
    private outbox: Outbox | null = null,
    private mirrors: Mirrors = new Map()
  ) {
    link.closed(() => {
      this.lost = true;
      [...this.pending.keys()].forEach((fail) => fail());
    });

    link.listen((message) => this.follow(message));

    link.listen((message) => message.kind === REFUSED && this.refused(String(message.of), message.cid, message.why));

    if (link.acks && outbox) {
      link.listen((message) => this.settle(message));
      outbox.waiting().forEach((entry) => link.send({ ...entry.message, cid: entry.cid }));
    }
  }

  closed(handle: () => void): Unsubscribe {
    return this.link.closed(handle);
  }

  private follow(message: Wire): void {
    if (message.kind === 'ai-chat' && message.epoch) {
      const held = this.mirrors.get(message.chat);
      const next = message.changes ? held && applyChanges(held, message.epoch, message.changes) : this.merged(held, message);
      this.keep(message.chat, next);
    }

    const held = message.kind === 'ai-change' ? this.mirrors.get(message.chat) : undefined;
    held && this.keep(message.chat, applyChange(held, message.epoch, message.change));
  }

  private merged(held: Mirror<Wire> | undefined, message: Wire): Mirror<Wire> {
    const { epoch, seq, items } = message;
    if (!held || held.epoch !== epoch) {
      return { epoch, seq, items };
    }

    const filled = (item: Wire, at: number) => (item.kind === EARLIER_KIND ? held.items[at] ?? item : item);
    const from = this.asked.get(message.request);
    if (from !== undefined) {
      return { epoch, seq: held.seq, items: held.items.map((item, at) => (at < from && item.kind === EARLIER_KIND ? items[at] ?? item : item)) };
    }

    return seq < held.seq ? held : { epoch, seq, items: items.map(filled) };
  }

  private keep(chat: string, mirror: Mirror<Wire> | null | undefined): void {
    if (mirror) {
      this.mirrors.set(chat, mirror);

      return;
    }

    this.mirrors.delete(chat);
    this.link.send({ kind: 'ai-open', chat, request: nextRequest(), light: true });
  }

  private opening(chat: string, request: string): Wire {
    const held = this.mirrors.get(chat);

    return { kind: 'ai-open', chat, request, light: true, ...(held && { have: { epoch: held.epoch, seq: held.seq } }) };
  }

  older(chat: string): void {
    const from = (this.mirrors.get(chat)?.items.map((item) => item.kind).lastIndexOf(EARLIER_KIND) ?? -1) + 1;
    const key = `${chat}:${from}`;
    if (from === 0 || this.askedFor.has(key)) {
      return;
    }

    const request = nextRequest();
    this.askedFor.add(key);
    this.asked.set(request, from);
    this.link.send({ kind: 'ai-open', chat, request, light: true, earlier: from });
  }

  private settle({ kind, cid, chat }: Wire): void {
    if (kind === 'phone-held') {
      this.held.set(String(cid), String(chat));
      this.announce(String(chat), { kind: EventKind.Held, held: true });

      return;
    }
    if (kind !== 'phone-ack' && kind !== 'phone-taken-back') {
      return;
    }
    const entry = this.outbox?.find(String(cid));
    const waited = this.held.get(String(cid));
    this.held.delete(String(cid));
    this.outbox?.ack(String(cid));
    if (waited !== undefined) {
      this.announce(waited, { kind: EventKind.Held, held: this.holds(waited) });
    }
    if (kind === 'phone-taken-back' && entry) {
      this.announce(String(chat), { kind: EventKind.TakenBack, text: String(entry.message.text) });
    }
  }

  private holds(chat: string): boolean {
    return [...this.held.values()].includes(chat);
  }

  private announce(chat: string, event: ThreadEvent): void {
    this.watchers.forEach((watcher) => watcher.chat === chat && watcher.onEvent(event));
  }

  takeBack(threadId: string): void {
    this.held.forEach((chat, cid) => chat === threadId && this.link.send({ kind: 'phone-take-back', chat, cid }));
  }

  private refused(of: string, cid: unknown, why?: unknown): void {
    typeof cid === 'string' && this.outbox?.ack(cid);
    [...this.pending].filter(([, kinds]) => kinds.includes(of)).forEach(([fail]) => fail(why === PRIVATE ? PRIVATE : undefined));
    this.refusals.forEach((tell) => tell(of));
  }

  leave(): void {
    this.link.send({ kind: 'phone-unpair' });
  }

  private ask<T>(request: Wire | Wire[], answer: (message: Wire) => T | undefined): Promise<T> {
    return new Promise((resolve, reject) => {
      if (this.lost) {
        reject(new Error(LINK_LOST));
        return;
      }

      const sent = [request].flat();
      const fail = (why?: string) => (stop(), this.pending.delete(fail), reject(why === PRIVATE ? new PrivateFile() : new Error(this.lost ? LINK_LOST : REFUSED_AS[sent[0].kind] ?? REFUSED_FALLBACK)));
      const stop = this.link.listen((message) => {
        const value = answer(message);
        if (value === undefined) {
          return;
        }

        stop();
        this.pending.delete(fail);
        resolve(value);
      });
      this.pending.set(fail, sent.map((each) => each.kind));
      sent.forEach((each) => this.link.send(each));
    });
  }

  listThreads(): Promise<Thread[]> {
    return this.ask({ kind: 'ai-list' }, (message) => (message.kind === 'ai-chats' ? threadsOf(message) : undefined));
  }

  watchThreads(listener: (list: { threads: Thread[]; rail: Rail | null }) => void): Unsubscribe {
    return this.link.listen((message) => {
      if (message.kind !== 'ai-chats') {
        return;
      }

      listener({ threads: threadsOf(message), rail: railOf(message) });
    });
  }

  history(threadId: string): Promise<Item[]> {
    const request = nextRequest();

    return this.ask(this.opening(threadId, request), (message) =>
      message.kind !== 'ai-chat' || message.request !== request ? undefined : viewOf(this.mirrors.get(threadId)?.items ?? message.items)
    );
  }

  watch(threadId: string, onEvent: (event: ThreadEvent) => void): Unsubscribe {
    const refusal = (of: string) => onEvent({ kind: EventKind.Refused, of, text: REFUSED_AS[of] ?? REFUSED_FALLBACK });
    this.refusals.add(refusal);
    const watcher = { chat: threadId, onEvent };
    this.watchers.add(watcher);
    this.holds(threadId) && onEvent({ kind: EventKind.Held, held: true });
    const stop = this.link.listen((message) => {
      if (message.chat !== threadId) {
        return;
      }

      const mirror = this.mirrors.get(threadId);
      eventsOf(message, mirror !== undefined).forEach(onEvent);
      const changed = message.kind === 'ai-change' || (message.kind === 'ai-chat' && message.epoch);
      changed && mirror && onEvent({ kind: EventKind.Mirrored, items: viewOf(mirror.items) });
    });

    return () => (stop(), this.refusals.delete(refusal), this.watchers.delete(watcher));
  }

  close(): void {
    this.link.close?.();
  }

  watching(on: boolean): void {
    this.link.watching?.(on);
  }

  async send(threadId: string, text: string, attach?: Attach): Promise<void> {
    const message = sendMessage(threadId, text, attach);
    if (this.link.limit !== undefined && new TextEncoder().encode(JSON.stringify(message)).length > this.link.limit) {
      throw new Error(TOO_BIG);
    }

    if (!this.link.acks || !this.outbox) {
      this.link.send(message);

      return;
    }

    const entry = this.outbox.add(message);
    this.lost || this.link.send({ ...entry.message, cid: entry.cid });
  }

  async image(threadId: string, ref: ImageRef): Promise<{ uri: string }> {
    const reply = await Promise.race([
      this.ask({ kind: 'ai-image-get', image: ref, ...(isAway(threadId) && { chat: threadId }) }, (message) => (message.kind === 'ai-image-data' && message.hash === ref.hash ? message : undefined)),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error(PICTURE_GONE)), PICTURE_WAIT_MS))
    ]);

    if (reply.tooBig) {
      throw new Error(PICTURE_TOO_BIG_TO_SHOW);
    }

    return { uri: `data:${reply.mimeType};base64,${reply.data}` };
  }

  async setFace(threadId: string, look: FeegoLook): Promise<void> {
    await this.ask({ kind: 'feego-face-set', chat: threadId, look }, (message) => (message.kind === 'ai-chats' ? true : undefined));
  }

  routines(): Promise<Routine[]> {
    return this.ask({ kind: 'routines-list' }, routinesOf);
  }

  setRoutine(_threadId: string, routineId: string, enabled: boolean): Promise<Routine[]> {
    return this.ask({ kind: 'routine-enable', id: routineId, enabled }, routinesOf);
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

  importSession(session: Session, picked: string | null = null): Promise<Imported> {
    const request = nextRequest();

    return this.ask({ kind: 'import-session', source: session.source, id: session.id, picked, request }, (message): Imported | undefined => {
      if (message.kind === 'import-result' && message.error) {
        return { error: message.error };
      }

      return message.kind === 'ai-chat' && message.request === request && message.chat ? { chat: message.chat } : undefined;
    });
  }

  async rename(threadId: string, title: string): Promise<void> {
    this.link.send({ kind: 'ai-rename', chat: threadId, title });
  }

  async remove(threadId: string): Promise<void> {
    this.link.send({ kind: 'ai-delete', chat: threadId });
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

  async start(text: string, target: StartTarget = { provider: DEFAULT_AGENT }, attach?: Attach): Promise<string> {
    const named = { ...(target.slug && { slug: target.slug }), ...(target.project && { project: target.project }) };

    const request = nextRequest();
    const answer = await this.ask({ kind: 'ai-start', agent: target.provider, request, ...named }, (message) => {
      if (message.kind !== 'ai-chat' || message.request !== request) {
        return undefined;
      }

      return message.refused ? { refused: String(message.refused) } : (message.chat ?? undefined);
    });

    if (typeof answer !== 'string') {
      throw new Error(answer.refused === NO_PROJECT ? NEEDS_UPDATE : `This computer does not have ${answer.refused} open.`);
    }

    const chat = answer;
    await this.send(chat, text, attach);

    return chat;
  }

  async adopt(agent: string, items: AdoptItem[], chat?: string): Promise<string> {
    for (let left = ADOPT_TRIES; left > 0; left--) {
      const adopted = await this.adoptOnce(agent, items, chat);
      if (adopted.end === AdoptEnd.Made) {
        return adopted.chat;
      }

      if (adopted.end === AdoptEnd.Refused) {
        break;
      }
    }

    if (chat !== undefined) {
      throw new Error(NOT_KEPT);
    }

    return this.adoptFallback(agent, items);
  }

  private adoptOnce(agent: string, items: AdoptItem[], chat?: string): Promise<Adopted> {
    const request = nextRequest();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const silent = new Promise<Adopted>((resolve) => {
      timer = setTimeout(() => resolve({ end: AdoptEnd.Silent }), ADOPT_WAIT_MS);
    });
    const asked = this.ask<Adopted>({ kind: 'ai-adopt', agent, request, items, ...(chat !== undefined && { chat }) }, (message) => (message.kind === 'ai-chat' && message.request === request && message.chat ? { end: AdoptEnd.Made, chat: String(message.chat) } : undefined));
    const answered = asked.catch((error): Adopted => {
      if (this.lost) {
        throw error;
      }

      return { end: AdoptEnd.Refused };
    });

    return Promise.race([answered, silent]).finally(() => clearTimeout(timer));
  }

  private async adoptFallback(agent: string, items: AdoptItem[]): Promise<string> {
    const users = items.filter((item): item is Extract<AdoptItem, { role: 'user' }> => item.role === 'user');
    const first = users[0];
    if (!first) {
      throw new Error(REFUSED_FALLBACK);
    }

    const chat = await this.start(first.text, { provider: agent }, { context: null, files: [], mid: first.mid, ...(first.images?.length && { pictures: first.images }) });
    for (const next of users.slice(1)) {
      await this.send(chat, next.text, { context: null, files: [], mid: next.mid, ...(next.images?.length && { pictures: next.images }) });
    }

    return chat;
  }

  roster(): Promise<Roster> {
    let team: TeamAgent[] | null = null;
    let providers: Provider[] | null = null;

    return this.ask([{ kind: 'agent-defs-list' }, { kind: 'ai-list' }], (message) => {
      message.kind === 'agent-defs' && (team = message.agents.map(teamOf));
      message.kind === 'ai-agents' && (providers = message.agents.map(providerOf));

      return team && providers ? { team, providers } : undefined;
    });
  }

  async setAgentState(slug: string, state: AgentState): Promise<void> {
    this.link.send({ kind: 'agent-state-set', slug, state });
  }

  policy(onChange: (policy: string) => void): Unsubscribe {
    const stop = this.link.listen((message) => message.kind === 'ai-policy' && onChange(String(message.policy)));
    this.link.send({ kind: 'ai-list' });

    return stop;
  }

  async setPolicy(policy: string): Promise<void> {
    this.link.send({ kind: 'ai-policy', policy });
  }

  setup(threadId: string, onChange: (setup: Partial<ChatSetup>) => void): Unsubscribe {
    return this.link.listen((message) => {
      const found = message.chat === threadId ? SETUP[message.kind]?.(message) : null;
      found && onChange(found);
    });
  }

  async setConfig(threadId: string, config: string, value: string): Promise<void> {
    this.link.send({ kind: 'ai-config', id: config, value, chat: threadId });
  }

  async setMode(threadId: string, mode: string): Promise<void> {
    this.link.send({ kind: 'ai-mode', id: mode, chat: threadId });
  }

  async upgrade(threadId: string): Promise<void> {
    this.link.send({ kind: 'ai-upgrade-switch', chat: threadId });
  }

  async switchAgent(threadId: string, target: StartTarget): Promise<void> {
    const named = { ...(target.slug && { slug: target.slug }), ...(target.project && { project: target.project }) };
    const switched = this.ask({ kind: 'ai-switch', chat: threadId, agent: target.provider, ...named }, (message) => (message.kind === 'ai-chat' && message.chat === threadId ? true : undefined));
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error(SWITCH_FAILED)), SWITCH_WAIT_MS)));

    await Promise.race([switched, late]).finally(() => clearTimeout(timer));
  }

  private waitFor<T>(answer: (message: Wire) => T | undefined, ms: number, onTimeout: () => T | Promise<T> | never): Promise<T> {
    return new Promise((resolve, reject) => {
      const stop = this.link.listen((message) => {
        const value = answer(message);
        if (value === undefined) {
          return;
        }

        done();
        resolve(value);
      });
      const giveUp = () => (done(), Promise.resolve().then(onTimeout).then(resolve, reject));
      const timer = setTimeout(giveUp, ms);
      const stay = this.link.closed(giveUp);
      const done = () => (stop(), stay(), clearTimeout(timer));
    });
  }

  private settled(kind: string, done: (rows: Wire[]) => boolean): Promise<void> {
    return this.waitFor<string | null>(
      (message) => {
        if (message.kind === REFUSED && message.of === kind) {
          return REFUSED_AS[kind] ?? REFUSED_FALLBACK;
        }

        if (message.kind !== 'proposals') {
          return undefined;
        }

        return message.refused || (done(message.proposals) ? null : undefined);
      },
      ACCEPT_WAIT_MS,
      () => NO_ANSWER
    ).then((reason) => {
      if (reason) {
        throw refusalOf(reason);
      }
    });
  }

  private answered<T>(request: Wire, answer: (message: Wire) => T | undefined, ms: number): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Unreachable(NO_ANSWER)), ms)));

    return Promise.race([this.ask(request, answer), late]).finally(() => clearTimeout(timer));
  }

  private cards = new Map<string, Proposal>();
  private noteAsks = 0;
  private marksKnown = false;

  watchProposals(moved: () => void): Unsubscribe {
    const last = new Map<string, string>();

    return this.link.listen((message) => {
      const text = INBOX_TEXT[message.kind]?.(message);
      if (text === undefined || last.get(message.kind) === text) {
        return;
      }

      last.set(message.kind, text);
      moved();
    });
  }

  async mark(ids: string[], mark: InboxMark): Promise<void> {
    if (this.lost) {
      throw new Unreachable(LINK_LOST);
    }

    const shared = ids.flatMap((id) => this.cards.get(id) ?? []).map(sharedIdOf);
    if (this.marksKnown && shared.length > 0) {
      this.link.send({ kind: 'inbox-mark', ids: shared, mark });
    }
  }

  async proposals(): Promise<Proposal[]> {
    const listed = this.ask({ kind: 'proposals-list' }, (message) => (message.kind === 'proposals' ? message : undefined));
    const runs = this.ask({ kind: 'ai-list' }, (message) => (message.kind === 'agent-runs' ? (message.runs as Wire[]) : undefined));
    const notes = this.ask({ kind: 'swipes-list' }, (message) => (message.kind === 'swipes' ? message : undefined)).catch(() => NO_NOTES);
    const soon = <T>(asked: Promise<T>, late: T) => Promise.race([asked, new Promise<T>((resolve) => setTimeout(() => resolve(late), RUNS_WAIT_MS))]);
    const [rows, running, asking] = await Promise.all([listed, soon(runs, []), soon<Wire>(notes, NO_NOTES)]);
    const shape: Wire = rows.overview?.shape ?? {};
    const cards = [...rows.proposals.map((row: Wire) => cardOfProposal(row, shape[row.id])), ...reviewableRuns(running).map(cardOfRun), ...asking.cards.map(cardOfNote)];
    this.cards = new Map(cards.map((card) => [card.id, card]));
    this.marksKnown = asking.marks !== undefined;
    const later = new Set<string>(asking.marks?.later ?? []);

    return cards.map((card) => (later.has(sharedIdOf(card)) ? { ...card, later: true } : card));
  }

  async decide(proposalId: string, verdict: Verdict, say?: string): Promise<void> {
    if (this.lost) {
      throw new Unreachable(LINK_LOST);
    }

    const known = this.cards.get(proposalId);
    if (!known && (verdict === Verdict.Tweak || verdict === Verdict.Reply || verdict === Verdict.Another)) {
      throw new Error(NOT_IN_DECK);
    }

    const card = known ?? cardOfProposal({ id: proposalId, agent: '', project: '', route: '', line: '', state: 'ready' }, undefined);
    if (card.kind === CardKind.Note) {
      return this.answerNote(card.id, verdict, say);
    }

    if (card.kind === CardKind.Run && verdict === Verdict.Accept) {
      return this.applyRun(card.id);
    }

    if (card.kind === CardKind.Run && verdict === Verdict.Discard) {
      return this.discardRun(card.id);
    }

    if (card.kind === CardKind.Run && verdict === Verdict.Never) {
      const text = (say ?? card.title).trim();
      if (text) {
        this.link.send({ kind: 'never-again-add', text, where: 'phone' });
      }

      return this.discardRun(card.id);
    }

    const messages = messagesFor(card, verdict, say);
    const settling = verdict === Verdict.Accept || verdict === Verdict.Discard || (verdict === Verdict.Never && card.kind === CardKind.Proposal);
    const settled = settling ? this.settled(messages[messages.length - 1].kind, (rows) => !rows.some((row) => row.id === card.id)) : Promise.resolve();
    messages.forEach((message) => this.link.send(message));

    await settled;
  }

  private async answerNote(id: string, verdict: Verdict, say?: string): Promise<void> {
    const rid = `${PHONE_REQUEST_PREFIX}${Date.now()}-${(this.noteAsks += 1)}`;
    const about = { card: { id }, rid };
    const request = verdict === Verdict.Reply ? { kind: 'swipes-reply', ...about, text: say?.trim() } : { kind: 'swipes-run', ...about, decision: 'no' };
    const out = await this.answered(request, (message) => (message.kind === 'swipes-outcome' && message.rid === rid ? message : undefined), ACCEPT_WAIT_MS);
    if (!out.ok) {
      throw new Error(out.reason ?? REFUSED_FALLBACK);
    }
  }

  reviews(threadId: string, onChange: (sets: DirectionSet[]) => void): Unsubscribe {
    const stop = this.link.listen((message) => {
      if (message.kind !== 'proposals') {
        return;
      }

      onChange(directionSets([...message.proposals, ...(message.overview?.decided ?? [])], message.overview?.shape ?? {}, threadId));
    });
    this.link.send({ kind: 'proposals-list' });

    return stop;
  }

  async undo(proposalId: string): Promise<void> {
    if (this.lost) {
      throw new Unreachable(LINK_LOST);
    }

    const settled = this.settled('proposal-undo', (rows) => rows.some((row) => row.id === proposalId));
    this.link.send({ kind: 'proposal-undo', id: proposalId });

    await settled;
  }

  versions(_threadId?: string): Promise<Versions> {
    return this.answered({ kind: 'checkpoints' }, (message) => (message.kind === 'checkpoints' ? { possible: message.possible === true, say: message.say ?? null, versions: message.checkpoints.map(versionOf) } : undefined), REVIEW_WAIT_MS);
  }

  async restore(_threadId: string, ref: string): Promise<Restored> {
    const back = await this.answered({ kind: 'checkpoint-back', ref }, (message) => (message.kind === 'checkpoint-back' ? message : undefined), REVIEW_WAIT_MS);
    if (!back.ok) {
      throw new Error(back.text);
    }

    return { text: back.text, undo: back.undo ?? null };
  }

  async comments(_threadId?: string): Promise<Comments> {
    const heard = await this.answered({ kind: 'comments' }, (message) => (message.kind === 'comments' ? message : undefined), REVIEW_WAIT_MS);
    if (heard.error) {
      throw new Error(heard.error);
    }

    return commentsOf(heard);
  }

  async answerComment(_threadId: string, comment: Comment, text: string): Promise<Comments> {
    const draft = { body: text, parentId: comment.id, selector: comment.selector, sourceFile: comment.file, sourceLine: comment.line, sourceCol: comment.column };
    const isThere = (rows: Wire[]) => rows.some((row) => row.parentId === comment.id && row.body === text);
    const heard = await this.answered({ kind: 'comment-add', draft }, (message) => (message.kind === 'comments' && (message.error || !message.enabled || isThere(message.comments)) ? message : undefined), REVIEW_WAIT_MS);
    if (heard.error || !heard.enabled) {
      throw new Error(heard.error ?? NOT_SHARED);
    }

    return commentsOf(heard);
  }

  file(threadId: string, path: string, line?: number): Promise<FileView> {
    const rid = `f${(this.fileCount += 1)}`;

    return this.ask({ kind: 'phone-file', chat: threadId, path, line, rid }, (message) => (message.kind === 'phone-file-data' && message.rid === rid ? fileViewOf(message) : undefined)).catch((error: Error) => {
      if (error instanceof PrivateFile) {
        return { ok: false, path, reason: PRIVATE_REASON, private: true };
      }

      throw error;
    });
  }

  runs(onChange: (rows: Run[]) => void): Unsubscribe {
    const stop = this.link.listen((message) => message.kind === 'agent-runs' && onChange(runsOfWire(message.runs ?? [])));
    this.link.send({ kind: 'ai-list' });

    return stop;
  }

  private waitForRun(id: string, done: (settled: Settled) => string | null | undefined): Promise<void> {
    return this.waitFor<string | null>(
      (message) => {
        if (message.kind !== 'agent-runs') {
          return undefined;
        }

        return done(settledOf(runsOfWire(message.runs ?? []), id));
      },
      RUN_WAIT_MS,
      () => NO_ANSWER
    ).then((reason) => {
      if (reason) {
        throw refusalOf(reason);
      }
    });
  }

  applyRun(runId: string): Promise<void> {
    const settled = this.waitForRun(runId, (now) => (now.outcome === Outcome.Waiting ? undefined : now.outcome === Outcome.Refused ? now.reason : null));
    this.link.send({ kind: 'agent-run-approve', id: runId });

    return settled;
  }

  discardRun(runId: string): Promise<void> {
    const settled = this.waitForRun(runId, (now) => (now.outcome === Outcome.Applied ? null : undefined));
    this.link.send({ kind: 'agent-run-reject', id: runId });

    return settled;
  }

  async showOnComputer(threadId: string, path: string, line?: number): Promise<void> {
    this.link.send({ kind: 'phone-show', chat: threadId, path, line });
  }

  pictures(proposalId: string): Promise<Pictures> {
    const found: Partial<Record<'before' | 'after', Picture>> = {};
    const answer = (message: Wire): Pictures | undefined => {
      if (message.kind !== 'proposal-picture' || message.id !== proposalId) {
        return undefined;
      }

      found[message.side as 'before' | 'after'] = message.png ? { uri: `${PNG_URI}${message.png}` } : { reason: message.reason ?? NO_PICTURE };

      return found.before && found.after ? { before: found.before, after: found.after } : undefined;
    };

    return this.answered({ kind: 'proposal-pictures', id: proposalId }, answer, PICTURES_WAIT_MS);
  }
}
