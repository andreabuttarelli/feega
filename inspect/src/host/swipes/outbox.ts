import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { plainName } from '../plain-name';
import { refusalOf } from './plain-title';

export const OUTBOX_DIR = join('.feega', 'outbox');

const GMAIL_SEND_TOOL = 'GMAIL_SEND_EMAIL';
const ADDRESS = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export enum App {
  Gmail = 'gmail'
}

export enum MessageState {
  Prepared = 'prepared',
  Sending = 'sending',
  Sent = 'sent',
  Failed = 'failed',
  Unknown = 'unknown',
  Discarded = 'discarded'
}

export type Draft = { app: App; title: string; to: string; subject: string; body: string; agent: string };

export type OutgoingMessage = Draft & { id: string; at: number; state: MessageState; reason?: string };

export type Deliver = (message: OutgoingMessage) => Promise<{ ok: true } | { ok: false; reason: string }>;

export type Sent = { ok: true } | { ok: false; reason: string };

const REFUSED: Partial<Record<MessageState, string>> = {
  [MessageState.Sending]: 'It is being sent right now',
  [MessageState.Sent]: 'It was already sent',
  [MessageState.Unknown]: 'It may have gone out before the app closed. Check the app, then say whether it was sent',
  [MessageState.Discarded]: 'It was thrown away'
};

const SENDABLE = new Set([MessageState.Prepared, MessageState.Failed]);
const EDITABLE = new Set([MessageState.Prepared, MessageState.Failed]);

type Deps = { root: () => string; deliver: Deliver; now: () => number; newId: () => string };

const NOT_SENT = 'The app did not send it';

const isRefusal = (answer: unknown): answer is { successful: false; error?: string } => typeof answer === 'object' && answer !== null && (answer as { successful?: unknown }).successful === false;

export const gmailDelivery =
  (runTool: (tool: string, args: Record<string, unknown>) => Promise<unknown>): Deliver =>
  async (message) => {
    const answer = await runTool(GMAIL_SEND_TOOL, { recipient_email: message.to, subject: message.subject, body: message.body, is_html: false, include_signature: false });
    if (isRefusal(answer)) {
      return { ok: false, reason: answer.error ?? NOT_SENT };
    }

    return { ok: true };
  };

export function outbox({ root, deliver, now, newId }: Deps) {
  const locks = new Map<string, Promise<unknown>>();
  const dir = () => join(root(), OUTBOX_DIR);
  const fileOf = (id: string) => join(dir(), `${plainName(id)}.json`);

  const exclusive = <T>(id: string, work: () => Promise<T>): Promise<T> => {
    const next = (locks.get(id) ?? Promise.resolve()).then(work, work);
    locks.set(id, next.catch(() => undefined));

    return next;
  };

  async function save(message: OutgoingMessage): Promise<void> {
    await mkdir(dir(), { recursive: true });
    await writeFile(fileOf(message.id), `${JSON.stringify(message, null, 2)}\n`);
  }

  async function load(id: string): Promise<OutgoingMessage | null> {
    const text = await readFile(fileOf(id), 'utf8').catch(() => null);

    return text === null ? null : (JSON.parse(text) as OutgoingMessage);
  }

  async function list(): Promise<OutgoingMessage[]> {
    const names = await readdir(dir()).catch(() => [] as string[]);
    const all = await Promise.all(names.filter((name) => name.endsWith('.json')).map((name) => load(name.slice(0, -'.json'.length))));

    return all.flatMap((message) => (message ? [message] : [])).sort((a, b) => a.at - b.at);
  }

  async function prepare(draft: Draft): Promise<OutgoingMessage> {
    const unclear = refusalOf(draft.title);
    if (unclear) {
      throw new Error(unclear);
    }
    if (!ADDRESS.test(draft.to)) {
      throw new Error(`"${draft.to}" is not an email address`);
    }
    if (!draft.body.trim()) {
      throw new Error('The message has no text');
    }
    const message: OutgoingMessage = { ...draft, id: newId(), at: now(), state: MessageState.Prepared };
    await save(message);

    return message;
  }

  const edit = (id: string, patch: Partial<Pick<Draft, 'to' | 'subject' | 'body'>>): Promise<Sent> =>
    exclusive(id, async () => {
      const found = await load(id);
      if (!found || !EDITABLE.has(found.state)) {
        return { ok: false, reason: (found && REFUSED[found.state]) || 'It is gone' };
      }
      await save({ ...found, ...patch });

      return { ok: true };
    });

  const send = (id: string): Promise<Sent> =>
    exclusive(id, async () => {
      const found = await load(id);
      if (!found || !SENDABLE.has(found.state)) {
        return { ok: false, reason: (found && REFUSED[found.state]) || 'It is gone' };
      }
      await save({ ...found, state: MessageState.Sending });

      try {
        const out = await deliver(found);
        await save(out.ok ? { ...found, state: MessageState.Sent } : { ...found, state: MessageState.Failed, reason: out.reason });

        return out;
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        await save({ ...found, state: MessageState.Unknown, reason });

        return { ok: false, reason: REFUSED[MessageState.Unknown] ?? reason };
      }
    });

  async function recover(): Promise<void> {
    for (const message of await list()) {
      if (message.state === MessageState.Sending) {
        await save({ ...message, state: MessageState.Unknown });
      }
    }
  }

  const settle = (id: string, state: MessageState.Prepared | MessageState.Sent): Promise<void> =>
    exclusive(id, async () => {
      const found = await load(id);
      if (found?.state === MessageState.Unknown) {
        await save({ ...found, state });
      }
    });

  const moveTo = (id: string, from: MessageState, to: MessageState): Promise<void> =>
    exclusive(id, async () => {
      const found = await load(id);
      if (found?.state === from) {
        await save({ ...found, state: to });
      }
    });

  return {
    list,
    prepare,
    edit,
    send,
    recover,
    settle,
    discard: (id: string) => moveTo(id, MessageState.Prepared, MessageState.Discarded),
    restore: (id: string) => moveTo(id, MessageState.Discarded, MessageState.Prepared)
  };
}

export type Outbox = ReturnType<typeof outbox>;

export const agentView = ({ prepare, list }: Outbox): Pick<Outbox, 'prepare' | 'list'> => ({ prepare, list });
