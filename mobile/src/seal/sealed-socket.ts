import { Channel, HELLO_KIND, clientFinish, clientStart, type ClientStart, type Welcome } from './seal';

const CONNECTING = 0;
const OPEN = 1;
const HELD_LIMIT = 200;

type Event = { data?: string; code?: number };

export type SealableSocket = {
  readyState: number;
  send: (text: string) => void;
  close?: () => void;
  refused?: () => boolean;
  addEventListener: (type: string, handler: (event: Event) => void) => void;
};

function welcomeOf(text: string): Welcome | null {
  try {
    const message = JSON.parse(text) as { kind?: unknown; eph?: unknown; sig?: unknown };

    return message.kind === HELLO_KIND && typeof message.eph === 'string' && typeof message.sig === 'string' ? { eph: message.eph, sig: message.sig } : null;
  } catch {
    return null;
  }
}

export function sealedSocket(raw: SealableSocket, { hostKey, hostId }: { hostKey: string; hostId: string }): SealableSocket {
  const handlers: Record<string, ((event: Event) => void)[]> = {};
  const held: string[] = [];
  let start: ClientStart | null = null;
  let channel: Channel | null = null;
  let refused = false;

  const emit = (type: string, event: Event) => (handlers[type] ?? []).forEach((handle) => handle(event));

  raw.addEventListener('open', () => {
    start = clientStart();
    raw.send(JSON.stringify({ kind: HELLO_KIND, ...start.hello }));
  });
  raw.addEventListener('close', (event) => emit('close', event));
  raw.addEventListener('message', (event) => {
    const text = String(event.data);
    if (channel) {
      const plain = channel.openText(text);
      plain !== null && emit('message', { data: plain });

      return;
    }

    const welcome = start && !refused ? welcomeOf(text) : null;
    if (!welcome || !start) {
      return;
    }

    channel = clientFinish(hostKey, hostId, start, welcome);
    if (!channel) {
      refused = true;
      held.length = 0;
      raw.close?.();

      return;
    }

    const open = channel;
    held.splice(0).forEach((line) => raw.send(open.sealText(line)));
    emit('open', {});
  });

  return {
    get readyState() {
      return channel && raw.readyState === OPEN ? OPEN : raw.readyState === OPEN ? CONNECTING : raw.readyState;
    },
    send: (text) => {
      if (channel) {
        raw.send(channel.sealText(text));

        return;
      }

      refused || held.length >= HELD_LIMIT || held.push(text);
    },
    close: () => raw.close?.(),
    refused: () => refused,
    addEventListener: (type, handler) => void (handlers[type] ??= []).push(handler)
  };
}
