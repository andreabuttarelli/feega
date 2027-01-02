import { TEAM_LIMITS } from '../../agents/team';
import { MAX_TEXT } from '../phone/phone-standing';
import { GroupCall, type GroupCard, type GroupLink, type GroupNote, type GroupReply, type Member } from '../ai/group-messages';

export const GROUP_CALL = 'group-call';
export const GROUP_ANSWER = 'group-answer';
export const GROUP_REFUSED = 'message-refused';

const MAX_ID = 200;
const SAFE_ID = /^[\w.:-]+$/;
const SAFE_PART = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_LABEL = 200;
const MAX_FACE = 40;
const MAX_CHATS = 64;
const MAX_KEPT = 300;

export { GroupCall };

export type VettedCall = { cid: string; call: GroupCall; body: unknown };

export type GroupCalls = { answer: (call: GroupCall, body: unknown, cid: string) => Promise<unknown> };

const keepBy = <T>() => {
  const kept = new Map<string, Promise<T>>();
  let seen = 0;

  return (key: string, run: () => Promise<T>): Promise<T> => {
    const known = kept.get(key);
    if (known) {
      return known;
    }
    const running = run();
    kept.set(key, running);
    seen += 1;
    if (seen > MAX_KEPT) {
      const oldest = kept.keys().next().value;
      if (oldest !== undefined) {
        kept.delete(oldest);
      }
    }

    return running;
  };
};

const isText = (value: unknown, max: number): value is string => typeof value === 'string' && value.length <= max;

const isId = (value: unknown): value is string => isText(value, MAX_ID) && SAFE_ID.test(value);

const isLabel = (value: unknown): value is string => isText(value, MAX_LABEL) && value.length > 0;

const isPart = (value: unknown): value is string => typeof value === 'string' && SAFE_PART.test(value);

const isProvider = (value: unknown): value is string => typeof value === 'string' && /^[a-z0-9_-]{1,64}$/.test(value);

const isFace = (value: unknown): boolean => {
  const look = value as { shape?: unknown; color?: unknown; face?: unknown } | null;

  return Boolean(look && typeof look === 'object' && isText(look.shape, MAX_FACE) && isText(look.color, MAX_FACE) && isText(look.face, MAX_FACE));
};

const cardOf = (raw: unknown): GroupCard | null => {
  const card = raw as Partial<GroupCard> | null;
  if (!card || typeof card !== 'object' || !isId(card.chat) || !isPart(card.project) || !isLabel(card.projectName) || !isLabel(card.name) || !isFace(card.face) || !isProvider(card.provider)) {
    return null;
  }

  return { chat: card.chat, project: card.project, projectName: card.projectName, name: card.name, face: card.face, provider: card.provider } as GroupCard;
};

const noteOf = (raw: unknown): GroupNote | null => {
  const note = raw as Partial<GroupNote> | null;
  if (!note || typeof note !== 'object') {
    return null;
  }
  const from = cardOf(note.from);
  const chatsOk = Array.isArray(note.chats) && note.chats.length <= MAX_CHATS && note.chats.every(isId);
  const messagesOk = typeof note.messages === 'number' && Number.isInteger(note.messages) && note.messages >= 0 && note.messages <= TEAM_LIMITS.maxMessages;
  if (!from || !isId(note.to) || !isText(note.text, MAX_TEXT) || !isId(note.run) || !isId(note.origin) || !chatsOk || !messagesOk) {
    return null;
  }

  return { from, to: note.to, text: note.text, run: note.run, origin: note.origin, chats: [...note.chats!], messages: note.messages! };
};

const chatBody = (raw: unknown): { chat: string } | null => {
  const body = raw as { chat?: unknown } | null;
  if (!body || typeof body !== 'object' || !isId(body.chat)) {
    return null;
  }

  return { chat: body.chat };
};

const pairBody =
  (field: 'handle' | 'run') =>
  (raw: unknown): Record<string, unknown> | null => {
    const body = raw as Record<string, unknown> | null;
    if (!body || typeof body !== 'object' || !isId(body.chat) || !isId(body[field])) {
      return null;
    }

    return { chat: body.chat, [field]: body[field] };
  };

const BODY_OF: Record<GroupCall, (raw: unknown) => unknown | null> = {
  [GroupCall.Chat]: chatBody,
  [GroupCall.Deliver]: noteOf,
  [GroupCall.Reply]: pairBody('handle'),
  [GroupCall.Spend]: pairBody('run'),
  [GroupCall.Stop]: pairBody('run')
};

export function vettedCall(message: { kind?: unknown; cid?: unknown; call?: unknown; body?: unknown } | null): VettedCall | null {
  if (!message || message.kind !== GROUP_CALL || !isId(message.cid)) {
    return null;
  }
  if (typeof message.call !== 'string' || !Object.hasOwn(BODY_OF, message.call)) {
    return null;
  }
  const call = message.call as GroupCall;
  const body = BODY_OF[call](message.body);
  if (body === null) {
    return null;
  }

  return { cid: message.cid, call, body };
}

export function groupCalls(link: GroupLink): GroupCalls {
  const local = link.local ?? link;
  const replyOn = keepBy<GroupReply>();
  const callOn = keepBy<unknown>();

  const openChat = async (chat: string): Promise<Member | null> => {
    const found = await local.find(chat);

    return found?.open ? found : null;
  };

  async function answer(call: GroupCall, body: unknown, cid: string): Promise<unknown> {
    switch (call) {
      case GroupCall.Chat:
        return openChat((body as { chat: string }).chat);
      case GroupCall.Deliver:
        return callOn(cid, () => local.deliver(body as GroupNote));
      case GroupCall.Reply: {
        const { chat, handle } = body as { chat: string; handle: string };
        return replyOn(handle, () => local.answer(chat, handle));
      }
      case GroupCall.Spend: {
        const { chat, run } = body as { chat: string; run: string };
        return callOn(cid, () => local.spend(chat, run));
      }
      case GroupCall.Stop: {
        const { chat, run } = body as { chat: string; run: string };
        return callOn(cid, async () => {
          await local.stop(chat, run);
          return null;
        });
      }
    }

    return null;
  }

  return { answer };
}
