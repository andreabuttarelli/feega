import type { HostKeyPair } from '../../../../packages/share-protocol/src/host-proof';
import { hostAccept, type SealedChannel } from '../../../../packages/share-protocol/src/seal';

const HELLO_KIND = 'e2ee';
const HELD_LIMIT = 200;

type Say = (text: string) => void;

export type Wire = {
  sealed: () => boolean;
  fromVisitor: (text: string, send: Say, deliver: Say) => Promise<void>;
  toVisitor: (text: string, send: Say) => void;
};

export type SealOptions = { identity: HostKeyPair; hostId: string; allowPlain?: true };

export const openWire: Wire = {
  sealed: () => false,
  fromVisitor: async (text, _send, deliver) => deliver(text),
  toVisitor: (text, send) => send(text)
};

function helloOf(text: string): { eph: string; v?: number } | null {
  try {
    const message = JSON.parse(text) as { kind?: unknown; eph?: unknown; v?: unknown };

    return message.kind === HELLO_KIND && typeof message.eph === 'string' ? { eph: message.eph, ...(message.v !== undefined && { v: message.v as number }) } : null;
  } catch {
    return null;
  }
}

function sendSealed(channel: SealedChannel, text: string, send: Say): void {
  const wire = channel.sealText(text);
  wire !== null && send(wire);
}

export function sealedWire({ identity, hostId, allowPlain }: SealOptions): Wire {
  let channel: SealedChannel | null = null;
  let plain = false;
  const held: string[] = [];

  return {
    sealed: () => channel !== null,
    fromVisitor: async (text, send, deliver) => {
      if (channel) {
        const plain = channel.openText(text);
        plain !== null && deliver(plain);

        return;
      }

      if (plain) {
        deliver(text);

        return;
      }

      const hello = helloOf(text);
      const accepted = hello && (await hostAccept(identity, hostId, hello));
      if (!accepted && allowPlain && !hello) {
        plain = true;
        held.splice(0).forEach((line) => send(line));
        deliver(text);

        return;
      }
      if (!accepted) {
        return;
      }

      channel = accepted.channel;
      send(JSON.stringify({ kind: HELLO_KIND, ...accepted.welcome }));
      held.splice(0).forEach((line) => sendSealed(accepted.channel, line, send));
    },
    toVisitor: (text, send) => {
      if (plain) {
        send(text);

        return;
      }
      if (channel) {
        sendSealed(channel, text, send);

        return;
      }

      held.length < HELD_LIMIT && held.push(text);
    }
  };
}
