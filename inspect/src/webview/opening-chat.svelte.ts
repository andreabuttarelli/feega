import { DirectOutcome, askDirect, type DirectBlock, type DirectTurn, type StreamFetch } from '../../../packages/direct-answer/src';
import type { AcpId } from '../host/ai/acp-agents';
import type { Picture } from '../host/ai/agent-session';
import { ItemKind, type Item } from '../host/ai/transcript';
import { ToHost, type AdoptItem, type HostMessage } from '../messages';
import { aiSaid, claim, hold, release, type ChatState } from './ai-state.svelte';

export const OPENING_ASK_PATH = '/__feega/ask';
export const HAND_OVER_MS = 20_000;
const OPENING_AGENT = 'feega' as AcpId;

export enum OpeningPhase {
  Idle = 'idle',
  Answering = 'answering',
  Waiting = 'waiting',
  Handing = 'handing',
  Done = 'done'
}

export type OpeningPicture = Picture & { id: string };

export type OpeningPair = {
  mid: string;
  question: string;
  answer: string;
  pictures?: OpeningPicture[];
};

export type OpeningWait = {
  mid: string;
  question: string;
  pictures?: OpeningPicture[];
};

export type OpeningCurrent = {
  mid: string;
  question: string;
  partial: string;
  pictures?: OpeningPicture[];
};

export type PlainInput = {
  pictures: number;
  files: number;
  chip: boolean;
  attachments: number;
  chat: string | null;
};

export type OpeningView = {
  active: boolean;
  phase: OpeningPhase;
  thinking: boolean;
  waiting: boolean;
  holding: boolean;
  items: Item[];
};

export type ConnectTarget = {
  agent: AcpId;
  slug?: string;
  claim: (onChat: (chat: string) => void) => string;
  host: (message: HostMessage) => void;
  said: (question: string, mid: string) => void;
};

export type OpeningDeps = {
  url?: string;
  send?: StreamFetch;
  newId?: () => string;
  handOverMs?: number;
  onUpdate?: (view: OpeningView) => void;
};

export const isPlainOpening = (input: PlainInput): boolean =>
  input.files === 0 && !input.chip && input.attachments === 0 && input.chat === null;

const userContent = (question: string, pictures: readonly OpeningPicture[] = []): DirectTurn['content'] => {
  if (pictures.length === 0) {
    return question;
  }

  const blocks: DirectBlock[] = [];
  if (question !== '') {
    blocks.push({ type: 'text', text: question });
  }
  for (const picture of pictures) {
    blocks.push({ type: 'image', id: picture.id });
  }

  return blocks;
};

export const openingTurns = (pairs: OpeningPair[], question: string, pictures: readonly OpeningPicture[] = []): DirectTurn[] => [
  ...pairs.flatMap((pair): DirectTurn[] => [
    { role: 'user', content: userContent(pair.question, pair.pictures) },
    { role: 'assistant', content: pair.answer }
  ]),
  { role: 'user', content: userContent(question, pictures) }
];

const refsOf = (pictures?: OpeningPicture[]): { hash: string; mimeType: string }[] => (pictures ?? []).map((picture) => ({ hash: picture.id, mimeType: picture.mimeType }));

export function openingItems(pairs: OpeningPair[], current: OpeningCurrent | null, pending: OpeningWait[]): Item[] {
  const items: Item[] = [];

  for (const pair of pairs) {
    items.push({ kind: ItemKind.User, text: pair.question, context: null, images: refsOf(pair.pictures), local: true, mids: [pair.mid] });
    items.push({ kind: ItemKind.Agent, text: pair.answer });
  }

  if (current) {
    items.push({ kind: ItemKind.User, text: current.question, context: null, images: refsOf(current.pictures), local: true, mids: [current.mid] });
    if (current.partial.length > 0) {
      items.push({ kind: ItemKind.Agent, text: current.partial });
    }
  }

  for (const wait of pending) {
    items.push({ kind: ItemKind.User, text: wait.question, context: null, images: refsOf(wait.pictures), local: true, mids: [wait.mid] });
  }

  return items;
}

export const adoptItemsOf = (pairs: OpeningPair[]): AdoptItem[] =>
  pairs.flatMap((pair): AdoptItem[] => [
    { role: 'user', text: pair.question, mid: pair.mid, ...(pair.pictures?.length && { images: pair.pictures.map(({ mimeType, data }) => ({ mimeType, data })) }) },
    { role: 'agent', text: pair.answer }
  ]);

export function createOpeningChat(deps: OpeningDeps = {}) {
  const url = deps.url ?? OPENING_ASK_PATH;
  const newId = deps.newId ?? (() => crypto.randomUUID());
  const handOverMs = deps.handOverMs ?? HAND_OVER_MS;
  let phase = OpeningPhase.Idle;
  let pairs: OpeningPair[] = [];
  let current: OpeningCurrent | null = null;
  let pending: OpeningWait[] = [];
  let moving: OpeningWait | null = null;
  let adopting = false;
  let target: ConnectTarget | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const active = () => pairs.length > 0 || pending.length > 0 || current !== null || moving !== null;

  const view = (): OpeningView => ({
    active: active(),
    phase,
    thinking: current !== null && current.partial.length === 0,
    waiting: phase === OpeningPhase.Waiting,
    holding: active() && phase !== OpeningPhase.Done,
    items: openingItems(pairs, current, moving ? [moving, ...pending] : pending)
  });

  const emit = () => deps.onUpdate?.(view());

  const turnTo = (next: OpeningPhase) => {
    phase = next;
    emit();
  };

  const messageOf = ({ mid, question, pictures }: OpeningWait) => ({ kind: ToHost.AiSend as const, mid, text: question, context: null, images: (pictures ?? []).map(({ mimeType, data }) => ({ mimeType, data })), files: [] });

  function startChat(to: ConnectTarget) {
    const [first, ...rest] = pending;
    moving = first;
    pending = rest;
    adopting = false;
    timer = setTimeout(giveUp, handOverMs);
    emit();
    to.host({ ...messageOf(first), run: to.agent, slug: to.slug, request: to.claim(arrived) });
  }

  function arrived(chat: string) {
    if (phase !== OpeningPhase.Handing || !target) {
      return;
    }

    clearTimeout(timer);
    const { host, said } = target;
    const left = pending;
    moving = null;
    pending = [];
    turnTo(OpeningPhase.Done);
    left.forEach((wait, at) => {
      if (adopting && at === 0) {
        said(wait.question, wait.mid);
      }
      host({ ...messageOf(wait), chat });
    });
  }

  function giveUp() {
    if (phase !== OpeningPhase.Handing || !target) {
      return;
    }

    if (pending.length > 0) {
      startChat(target);
      return;
    }

    turnTo(OpeningPhase.Done);
  }

  function handOver(to: ConnectTarget) {
    turnTo(OpeningPhase.Handing);
    if (pairs.length === 0) {
      startChat(to);
      return;
    }

    adopting = true;
    timer = setTimeout(giveUp, handOverMs);

    to.host({ kind: ToHost.AiAdopt, agent: OPENING_AGENT, request: to.claim(arrived), items: adoptItemsOf(pairs) });
  }

  async function answer(wait: OpeningWait): Promise<DirectOutcome> {
    current = { ...wait, partial: '' };
    turnTo(OpeningPhase.Answering);

    const result = await askDirect({
      url,
      body: JSON.stringify({ turns: openingTurns(pairs, wait.question, wait.pictures) }),
      send: deps.send,
      onText: (partial) => {
        current = { ...wait, partial };
        emit();
      }
    });

    current = null;
    if (result.outcome === DirectOutcome.Answered) {
      pairs = [...pairs, { ...wait, answer: result.text }];
    } else {
      pending = [wait, ...pending];
    }

    return result.outcome;
  }

  async function run() {
    while (pending.length > 0 && !target) {
      const [next, ...rest] = pending;
      pending = rest;
      if ((await answer(next)) !== DirectOutcome.Answered) {
        break;
      }
    }

    if (target) {
      handOver(target);
      return;
    }

    turnTo(pending.length > 0 ? OpeningPhase.Waiting : OpeningPhase.Idle);
  }

  function ask(question: string, pictures: OpeningPicture[] = []) {
    pending = [...pending, { mid: newId(), question, ...(pictures.length > 0 && { pictures }) }];
    if (phase !== OpeningPhase.Idle || target) {
      emit();
      return;
    }

    void run();
  }

  function connect(to: ConnectTarget) {
    if (target || !active()) {
      return;
    }

    target = to;
    if (phase !== OpeningPhase.Answering) {
      handOver(to);
    }
  }

  return { ask, connect, view };
}

type StoreChat = { ask: (question: string, pictures?: OpeningPicture[]) => void; connect: (to: Pick<ConnectTarget, 'agent' | 'slug' | 'host'>) => void; readonly view: OpeningView };

const chats = new WeakMap<ChatState, StoreChat>();

function storeChat(store: ChatState): StoreChat {
  let view = $state.raw<OpeningView>(createOpeningChat().view());
  const chat = createOpeningChat({
    onUpdate: (next) => {
      view = next;
      if (!next.holding) {
        release(store);
        return;
      }

      hold(store);
      store.items = next.items;
    }
  });

  return {
    ask: chat.ask,
    connect: (to) => chat.connect({ ...to, claim: (onChat) => claim(store, onChat), said: (question, mid) => aiSaid(question, null, store, mid) }),
    get view() {
      return view;
    }
  };
}

export function openingChatOf(store: ChatState): StoreChat {
  const found = chats.get(store) ?? storeChat(store);
  chats.set(store, found);

  return found;
}
