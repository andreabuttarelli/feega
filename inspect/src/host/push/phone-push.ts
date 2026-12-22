import { PhoneOutcome, type PushEvent } from '../../../../packages/share-protocol/src/push';

export { PhoneOutcome };
import { optedOut } from '../usage';

export const PUSH_WINDOW_MS = 5000;
export const VIEWING_TTL_MS = 60 * 1000;
export const PUSH_BACKOFF_MS = 10 * 60 * 1000;

const QUIET_OUTCOMES: readonly PhoneOutcome[] = [PhoneOutcome.NoDevices, PhoneOutcome.Unavailable];

export type PhonePushDeps = {
  deliver: ((events: PushEvent[]) => Promise<PhoneOutcome>) | null;
  enabled: () => boolean;
  looking: (chat: string) => boolean;
  after: (ms: number, run: () => void) => void;
  now: () => number;
};

export const phonePushEnabled = (env: NodeJS.ProcessEnv, setting: boolean): boolean => setting && !optedOut(env);

export function phonePush({ deliver, enabled, looking, after, now }: PhonePushDeps): (event: PushEvent) => void {
  let batch: PushEvent[] = [];
  let quietUntil = 0;

  const flush = async () => {
    const events = batch;
    batch = [];
    if (!deliver || events.length === 0) {
      return;
    }

    const outcome = await deliver(events).catch(() => PhoneOutcome.Unavailable);
    if (QUIET_OUTCOMES.includes(outcome)) {
      quietUntil = now() + PUSH_BACKOFF_MS;
    }
  };

  return (event) => {
    if (!deliver || !enabled() || now() < quietUntil || (event.chat && looking(event.chat))) {
      return;
    }

    batch.push(event);
    if (batch.length === 1) {
      after(PUSH_WINDOW_MS, () => void flush());
    }
  };
}

export function newlyReady<T extends { id: string }>(known: Set<string>, ready: T[], announce: boolean): T[] {
  const fresh = ready.filter((each) => !known.has(each.id));
  fresh.forEach((each) => known.add(each.id));

  return announce ? fresh : [];
}

export function viewingBoard(now: () => number) {
  let shown = new Set<string>();
  let focused = false;
  let reportedAt = -Infinity;

  return {
    report(chats: string[], hasFocus: boolean) {
      shown = new Set(chats);
      focused = hasFocus;
      reportedAt = now();
    },
    looking: (chat: string): boolean => focused && now() - reportedAt <= VIEWING_TTL_MS && shown.has(chat)
  };
}
