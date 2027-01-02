import { persisted } from '../persisted';
import type { SendPicture, StartTarget } from '../transport/types';

const KEY = 'feega.held-first';
const BREAK = '\n\n';

export type Held = { text: string; mid: string; at: number; target?: StartTarget; computer?: string; pictures?: SendPicture[] };

type All = Record<string, Held>;

let held: All = {};
let loading: Promise<void> | null = null;
const sending = new Set<string>();
const sent = new Map<string, string>();
const listeners = new Set<() => void>();

const publish = (next: All): void => {
  held = next;
  listeners.forEach((listener) => listener());
};

const save = (): Promise<unknown> => persisted.set(KEY, JSON.stringify(held)).catch(() => undefined);

export const loadHeld = (): Promise<void> => {
  loading ??= persisted.get(KEY).then(
    (text) => publish({ ...(text ? (JSON.parse(text) as All) : {}), ...held }),
    () => undefined
  );

  return loading;
};

export const heldNow = (): All => held;

export const sentAs = (project: string): string | undefined => sent.get(project);

export const settleSent = (project: string): void => void sent.delete(project);

export const watchHeld = (listener: () => void): (() => void) => {
  listeners.add(listener);

  return () => void listeners.delete(listener);
};

export async function hold(project: string, message: Held): Promise<void> {
  await loadHeld();
  const earlier = held[project];
  sent.delete(project);
  const mid = sending.has(project) ? message.mid : (earlier?.mid ?? message.mid);
  const pictures = [...(earlier?.pictures ?? []), ...(message.pictures ?? [])];
  publish({ ...held, [project]: earlier ? { ...earlier, mid, text: `${earlier.text}${BREAK}${message.text}`, at: message.at, ...(pictures.length > 0 && { pictures }) } : message });
  await save();
}

export async function releaseHeld(project: string): Promise<Held | null> {
  await loadHeld();
  const message = held[project];
  if (!message || sending.has(project)) {
    return null;
  }

  const { [project]: _released, ...rest } = held;
  publish(rest);
  await save();

  return message;
}

export async function sendHeld(start: (project: string, message: Held) => Promise<string>): Promise<void> {
  await loadHeld();
  await Promise.all(
    Object.entries(held)
      .filter(([project]) => !sending.has(project))
      .map(async ([project, message]) => {
        sending.add(project);
        try {
          const chat = await start(project, message);
          sent.set(project, chat);
          const { [project]: now, ...rest } = held;
          const added = now.text.slice(message.text.length + BREAK.length);
          publish(added ? { ...rest, [project]: { ...now, text: added } } : rest);
          await save();
        } catch {
          return;
        } finally {
          sending.delete(project);
        }
      })
  );
}
