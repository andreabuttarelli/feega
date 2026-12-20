import { sealedClient } from './seal-client';

const CONNECTING = 0;
const OPEN = 1;

type Event = { data?: string; code?: number };

export type SealableSocket = {
  readyState: number;
  send: (text: string) => void;
  close?: () => void;
  addEventListener: (type: string, handler: (event: Event) => void) => void;
};

export type SealedSocketOptions = { hostKey: string; hostId: string };

export function sealedSocket(raw: SealableSocket, { hostKey, hostId }: SealedSocketOptions): SealableSocket {
  const handlers: Record<string, ((event: Event) => void)[]> = {};
  let sealed = false;

  const emit = (type: string, event: Event) => (handlers[type] ?? []).forEach((handle) => handle(event));

  const client = sealedClient({
    hostKey,
    hostId,
    send: (text) => raw.send(text),
    deliver: (text) => emit('message', { data: text })
  });

  raw.addEventListener('open', () => client.begin());
  raw.addEventListener('close', (event) => emit('close', event));
  raw.addEventListener('message', (event) => {
    const before = client.state();
    void client.receive(String(event.data)).then(() => {
      const after = client.state();
      if (after === 'refused' && before !== 'refused') {
        raw.close?.();

        return;
      }
      if (after === 'sealed' && !sealed) {
        sealed = true;
        emit('open', {});
      }
    });
  });

  return {
    get readyState() {
      return sealed && raw.readyState === OPEN ? OPEN : raw.readyState === OPEN ? CONNECTING : raw.readyState;
    },
    send: (text) => client.say(text),
    close: () => raw.close?.(),
    addEventListener: (type, handler) => void (handlers[type] ??= []).push(handler)
  };
}
