import { ChatPlace, writeAddress, type ChatAddress } from '../../../../packages/chat-address/src';
import type { FeegoLook } from '../../../../packages/faces/src';
import { refusalText, TEAM_LIMITS, vet, type Run, type Turn } from '../../agents/team';
import type { Groupmate } from '../../agents/group-roster';
import { PeerKind, type PeerFrom } from './transcript';

export type GroupCard = { chat: string; project: string; projectName: string; name: string; face: FeegoLook; provider: string };

export type Member = GroupCard & { open: boolean; computer?: string };

export enum GroupCall {
  Chat = 'chat',
  Deliver = 'deliver',
  Reply = 'reply',
  Spend = 'spend',
  Stop = 'stop'
}

export type GroupAway = {
  ask: (chat: string, call: GroupCall, body: unknown) => Promise<unknown | null>;
  find: (chat: string) => Promise<Member | null>;
};

export type GroupNote = { from: GroupCard; to: string; text: string; run: string; origin: string; chats: string[]; messages: number };

export type Spent = { messages: number; stopped: boolean };

export type GroupReply = { reply: string } | { error: string };

export type Delivered = { ok: true; handle: string } | { ok: false; error: string };

export type GroupLink = {
  mates: (chat: string) => string[];
  find: (chat: string) => Promise<Member | null>;
  deliver: (note: GroupNote) => Promise<Delivered>;
  answer: (chat: string, handle: string) => Promise<GroupReply>;
  spend: (chat: string, run: string) => Promise<Spent | null>;
  stop: (chat: string, run: string) => Promise<void>;
  local?: GroupLink;
};

export type GroupHost = {
  link: GroupLink;
  card: (chat: string) => Promise<GroupCard | null>;
  newId: () => string;
  hear: (chat: string, from: PeerFrom, kind: PeerKind, turn: Turn, text: string) => Promise<GroupReply>;
  keep: (outcome: Promise<GroupReply>) => string;
  cancel: (run: Run) => Promise<void>;
};

export type GroupSent = { ok: true; handle: string; later: true } | { ok: false; error: string };

type Link = { id: string; origin: string; foreign: boolean; peers: Set<string> };

const ELSEWHERE: Partial<Record<ChatPlace, string>> = {
  [ChatPlace.Cloud]: 'That chat is in Feega Cloud.'
};
const NOT_IN_GROUP = 'That chat is not in your group.';
const closedText = (mate: Member): string => `${mate.name} is in ${mate.projectName}, which is closed. Ask the person to open it, then send again.`;

const addressOf = (card: GroupCard & { computer?: string }): string =>
  card.computer ? writeAddress({ place: ChatPlace.Computer, computer: card.computer, project: card.project, chat: card.chat }) : writeAddress({ place: ChatPlace.Here, project: card.project, chat: card.chat });

const senderOf = (card: GroupCard): PeerFrom => ({ slug: card.chat, name: card.name, provider: card.provider, face: card.face, address: addressOf(card) });

const refused = (error: string): { ok: false; error: string } => ({ ok: false, error });

export function groupMessages({ link, card, newId, hear, keep, cancel }: GroupHost) {
  const runs = new Map<string, Run>();
  const links = new WeakMap<Run, Link>();

  const track = (run: Run, known: Link): Link => {
    links.set(run, known);
    runs.set(known.id, run);

    return known;
  };

  const linkOf = (run: Run, chat: string): Link => links.get(run) ?? track(run, { id: newId(), origin: chat, foreign: false, peers: new Set() });

  const member = async (id: string): Promise<Member | null> => {
    const here = await card(id);

    return here ? { ...here, open: true } : link.find(id);
  };

  const mates = async (chat: string): Promise<Member[]> => {
    if (!(await card(chat))) {
      return [];
    }
    const found = await Promise.all(link.mates(chat).map(member));

    return found.filter((each): each is Member => each !== null);
  };

  const roster = async (chat: string): Promise<Groupmate[]> => (await mates(chat)).map((mate) => ({ to: addressOf(mate), name: mate.name, provider: mate.provider, project: mate.projectName, open: mate.open }));

  const pay = async (run: Run): Promise<void> => {
    const known = links.get(run);
    if (!known?.foreign) {
      return;
    }
    const spent = await link.spend(known.origin, known.id);
    run.stopped ||= spent?.stopped ?? true;
    run.messages = spent?.messages ?? run.messages;
  };

  const spent = (id: string): Spent | null => {
    const run = runs.get(id);
    if (!run) {
      return null;
    }
    const before = { messages: run.messages, stopped: run.stopped };
    if (!run.stopped && run.messages < TEAM_LIMITS.maxMessages) {
      run.messages++;
    }

    return before;
  };

  const halt = (run: Run): void => {
    const known = links.get(run);
    known?.peers.forEach((peer) => void link.stop(peer, known.id).catch(() => undefined));
  };

  const stopped = async (id: string): Promise<void> => {
    const run = runs.get(id);
    if (!run) {
      runs.set(id, { messages: TEAM_LIMITS.maxMessages, stopped: true });
      return;
    }
    if (run.stopped) {
      return;
    }
    run.stopped = true;
    halt(run);
    await cancel(run);
  };

  async function across(note: GroupNote, known: Link, run: Run): Promise<GroupReply> {
    const sent = await link.deliver(note);
    if (!sent.ok) {
      return { error: sent.error };
    }
    if (run.stopped) {
      await link.stop(note.to, known.id);
    }

    return link.answer(note.to, sent.handle);
  }

  async function send(chat: string, turn: Turn, to: ChatAddress, text: string): Promise<GroupSent> {
    const elsewhere = ELSEWHERE[to.place];
    if (elsewhere) {
      return refused(elsewhere);
    }
    const me = await card(chat);
    const mate = me && link.mates(chat).includes(to.chat) ? await member(to.chat) : null;
    if (!me || !mate || mate.project !== to.project) {
      return refused(NOT_IN_GROUP);
    }
    if (to.place === ChatPlace.Computer && mate.computer !== to.computer) {
      return refused(NOT_IN_GROUP);
    }
    if (to.place === ChatPlace.Here && mate.computer !== undefined) {
      return refused(NOT_IN_GROUP);
    }
    if (!mate.open) {
      return refused(closedText(mate));
    }
    const check = { chain: turn.chats, to: mate.chat, run: turn.run, blocked: false };
    const local = await card(mate.chat);
    const refusal = () => {
      const broken = vet(check);

      return broken && refused(refusalText(broken, { ...check, chain: [me.name, mate.name], to: mate.name }));
    };
    const early = refusal();
    if (early) {
      return early;
    }
    await pay(turn.run);
    const late = refusal();
    if (late) {
      return late;
    }
    turn.run.messages++;

    const known = linkOf(turn.run, chat);
    const from = senderOf(me);
    let outcome: Promise<GroupReply>;
    if (local) {
      outcome = hear(mate.chat, from, PeerKind.Message, { run: turn.run, chain: [...turn.chain, mate.chat], chats: [...turn.chats, mate.chat] }, text);
    } else {
      known.peers.add(mate.chat);
      outcome = across({ from: me, to: mate.chat, text, run: known.id, origin: known.origin, chats: turn.chats, messages: turn.run.messages }, known, turn.run);
    }
    const handle = keep(outcome);
    void outcome.then((done) => hear(chat, senderOf(mate), PeerKind.Reply, turn, 'reply' in done ? done.reply : `could not answer: ${done.error}`));

    return { ok: true, handle, later: true };
  }

  async function receive(note: GroupNote): Promise<Delivered> {
    if (!(await card(note.to)) || !link.mates(note.to).includes(note.from.chat)) {
      return refused(NOT_IN_GROUP);
    }
    let run = runs.get(note.run);
    if (!run) {
      run = { messages: note.messages, stopped: false };
      track(run, { id: note.run, origin: note.origin, foreign: true, peers: new Set([note.origin]) });
    }
    links.get(run)?.peers.add(note.from.chat);
    const turn = { run, chain: [...note.chats, note.to], chats: [...note.chats, note.to] };

    return { ok: true, handle: keep(hear(note.to, senderOf(note.from), PeerKind.Message, turn, note.text)) };
  }

  return { send, receive, roster, pay, spent, halt, stopped };
}

export type GroupMessages = ReturnType<typeof groupMessages>;
