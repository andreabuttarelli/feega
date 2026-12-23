import { Channel, HELLO_KIND, Refusal, clientFinish, clientStart, type ClientStart, type Welcome } from './seal';

const CONNECTING = 0;
const OPEN = 1;
const HELD_LIMIT = 200;

type Event = { data?: string; code?: number };

export type SealableSocket = {
  readyState: number;
  send: (text: string) => void;
  close?: () => void;
  refusal?: () => Refusal | null;
  addEventListener: (type: string, handler: (event: Event) => void) => void;
};

function welcomeOf(text: string): Welcome | null {
  try {
    const message = JSON.parse(text) as { kind?: unknown; eph?: unknown; sig?: unknown; v?: unknown };
    const versioned = message.v === undefined || typeof message.v === 'number';

    return message.kind === HELLO_KIND && typeof message.eph === 'string' && typeof message.sig === 'string' && versioned ? { eph: message.eph, sig: message.sig, v: message.v as number | undefined } : null;
  } catch {
    return null;
  }
}

export function sealedSocket(raw: SealableSocket, { hostKey, hostId }: { hostKey: string; hostId: string }): SealableSocket {
  const handlers: Record<string, ((event: Event) => void)[]> = {};
  const held: string[] = [];
  let start: ClientStart | null = null;
  let channel: Channel | null = null;
  let refusal: Refusal | null = null;

  const emit = (type: string, event: Event) => (handlers[type] ?? []).forEach((handle) => handle(event));

  const sealAndSend = (text: string) => {
    const wire = channel?.sealText(text) ?? null;
    wire === null ? raw.close?.() : raw.send(wire);
  };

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

    const welcome = start && !refusal ? welcomeOf(text) : null;
    if (!welcome || !start) {
      return;
    }

    const finished = clientFinish(hostKey, hostId, start, welcome);
    if (!(finished instanceof Channel)) {
      refusal = finished;
      held.length = 0;
      raw.close?.();

      return;
    }

    channel = finished;
    held.splice(0).forEach(sealAndSend);
    emit('open', {});
  });

  return {
    get readyState() {
      return channel && raw.readyState === OPEN ? OPEN : raw.readyState === OPEN ? CONNECTING : raw.readyState;
    },
    send: (text) => {
      if (channel) {
        sealAndSend(text);

        return;
      }

      refusal || held.length >= HELD_LIMIT || held.push(text);
    },
    close: () => raw.close?.(),
    refusal: () => refusal,
    addEventListener: (type, handler) => void (handlers[type] ??= []).push(handler)
  };
}
