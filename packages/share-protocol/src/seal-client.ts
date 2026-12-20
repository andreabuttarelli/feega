import { Channel, clientFinish, clientStart, type ClientStart, type Welcome } from './seal';

export const HELLO_KIND = 'e2ee';

export enum SealState {
  Idle = 'idle',
  Asked = 'asked',
  Sealed = 'sealed',
  Refused = 'refused'
}

export type SealedClientOptions = {
  hostKey: string;
  hostId: string;
  send: (text: string) => void;
  deliver: (text: string) => void;
};

export type SealedClient = {
  begin: () => void;
  receive: (text: string) => Promise<void>;
  say: (text: string) => void;
  state: () => SealState;
};

const HELD_LIMIT = 200;

function welcomeOf(text: string): Welcome | null {
  try {
    const message = JSON.parse(text) as { kind?: unknown; eph?: unknown; sig?: unknown };

    return message.kind === HELLO_KIND && typeof message.eph === 'string' && typeof message.sig === 'string' ? { eph: message.eph, sig: message.sig } : null;
  } catch {
    return null;
  }
}

export function sealedClient({ hostKey, hostId, send, deliver }: SealedClientOptions): SealedClient {
  let state = SealState.Idle;
  let start: ClientStart | null = null;
  let channel: Channel | null = null;
  const held: string[] = [];

  return {
    begin: () => {
      start = clientStart();
      state = SealState.Asked;
      send(JSON.stringify({ kind: HELLO_KIND, ...start.hello }));
    },
    receive: async (text) => {
      if (channel) {
        const plain = channel.openText(text);
        plain !== null && deliver(plain);

        return;
      }

      const welcome = state === SealState.Asked && start ? welcomeOf(text) : null;
      if (!welcome || !start) {
        return;
      }

      channel = await clientFinish(hostKey, hostId, start, welcome);
      if (!channel) {
        state = SealState.Refused;
        held.length = 0;

        return;
      }

      state = SealState.Sealed;
      const open = channel;
      held.splice(0).forEach((line) => send(open.sealText(line)));
    },
    say: (text) => {
      if (channel) {
        send(channel.sealText(text));

        return;
      }

      state === SealState.Refused || held.length >= HELD_LIMIT || held.push(text);
    },
    state: () => state
  };
}
