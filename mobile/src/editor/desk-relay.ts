import { deskHears, deskHearScript, deskSays } from '../../../packages/app-bridge/src/bridge';

type Wire = { kind: string; [key: string]: unknown };

export type OwnerPort = { say: (message: Wire) => void; tap: (handle: (message: Wire) => void) => () => void };

const LINKED: Wire = { kind: 'desk-linked' };

const parsed = (text: string): Wire | null => {
  try {
    return JSON.parse(text) as Wire | null;
  } catch {
    return null;
  }
};

export function deskRelay(port: OwnerPort, inject: (script: string) => void) {
  const pass = (message: Wire) => inject(deskHearScript(JSON.stringify(message)));
  const close = port.tap((message) => deskHears(message.kind) && pass(message));
  pass(LINKED);

  return {
    said: (text: string): void => {
      const message = parsed(text);
      message && deskSays(message.kind) && port.say(message);
    },
    close
  };
}
