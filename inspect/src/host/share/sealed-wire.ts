import type { HostKeyPair } from '../../../../packages/share-protocol/src/host-proof';
import { hostAccept, type Channel } from '../../../../packages/share-protocol/src/seal';

const HELLO_KIND = 'e2ee';
const HELD_LIMIT = 200;

type Say = (text: string) => void;

export type Wire = {
  fromVisitor: (text: string, send: Say, deliver: Say) => Promise<void>;
  toVisitor: (text: string, send: Say) => void;
};

export type SealOptions = { identity: HostKeyPair; hostId: string };

export const openWire: Wire = {
  fromVisitor: async (text, _send, deliver) => deliver(text),
  toVisitor: (text, send) => send(text)
};

function helloOf(text: string): { eph: string } | null {
  try {
    const message = JSON.parse(text) as { kind?: unknown; eph?: unknown };

    return message.kind === HELLO_KIND && typeof message.eph === 'string' ? { eph: message.eph } : null;
  } catch {
    return null;
  }
}

export function sealedWire({ identity, hostId }: SealOptions): Wire {
  let channel: Channel | null = null;
  const held: string[] = [];

  return {
    fromVisitor: async (text, send, deliver) => {
      if (channel) {
        const plain = channel.openText(text);
        plain !== null && deliver(plain);

        return;
      }

      const hello = helloOf(text);
      const accepted = hello && (await hostAccept(identity, hostId, hello));
      if (!accepted) {
        return;
      }

      channel = accepted.channel;
      send(JSON.stringify({ kind: HELLO_KIND, ...accepted.welcome }));
      held.splice(0).forEach((line) => send(accepted.channel.sealText(line)));
    },
    toVisitor: (text, send) => {
      if (channel) {
        send(channel.sealText(text));

        return;
      }

      held.length < HELD_LIMIT && held.push(text);
    }
  };
}
