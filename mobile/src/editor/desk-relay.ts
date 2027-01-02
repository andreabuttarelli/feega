import { deskHears, deskHearScript, deskSays } from '../../../packages/app-bridge/src/bridge';

type Wire = { kind: string; [key: string]: unknown };

export type OwnerPort = { say: (message: Wire) => void; tap: (handle: (message: Wire) => void) => () => void };

export type KeptChats = { read: (chat: string) => string | null; write: (chat: string, text: string) => void };

const LINKED: Wire = { kind: 'desk-linked' };
const CHAT = 'ai-chat';
const OPEN = 'ai-open';
const RESTING = 'idle';

const parsed = (text: string): Wire | null => {
  try {
    return JSON.parse(text) as Wire | null;
  } catch {
    return null;
  }
};

const isWhole = (message: Wire): boolean => message.kind === CHAT && Array.isArray(message.items) && typeof message.chat === 'string';

export function deskRelay(port: OwnerPort | null, inject: (script: string) => void, kept: KeptChats) {
  const pass = (message: Wire) => inject(deskHearScript(JSON.stringify(message)));
  const keep = (message: Wire) => isWhole(message) && kept.write(String(message.chat), JSON.stringify({ ...message, state: RESTING }));
  const close = port?.tap((message) => {
    if (!deskHears(message.kind)) {
      return;
    }
    keep(message);
    pass(message);
  });
  const recall = ({ chat, request }: Wire) => {
    const last = typeof chat === 'string' ? parsed(kept.read(chat) ?? '') : null;
    last && pass({ ...last, request });
  };
  port && pass(LINKED);

  return {
    said: (text: string): void => {
      const message = parsed(text);
      if (!message || !deskSays(message.kind)) {
        return;
      }
      message.kind === OPEN && recall(message);
      port?.say(message);
    },
    close: () => close?.()
  };
}
