import { ToHost, type HostMessage } from '../messages';

export const WAKE_THROTTLE_MS = 2000;

const COMPOSER_PARTS = ['ai-input', 'ai-plus', 'ai-model-chip', 'ai-agent-chip', 'ai-send'];
const INTENT_EVENTS = ['pointerdown', 'keydown', 'input'];
const PARTS = COMPOSER_PARTS.map((part) => `[data-testid="${part}"]`).join(',');

export function watchChatIntent(target: Document, send: (message: HostMessage) => void, now: () => number = Date.now): () => void {
  let last = Number.NEGATIVE_INFINITY;
  const heard = (event: Event) => {
    if (!(event.target instanceof Element) || !event.target.closest(PARTS)) {
      return;
    }
    if (now() - last < WAKE_THROTTLE_MS) {
      return;
    }
    last = now();
    send({ kind: ToHost.AiWake });
  };
  INTENT_EVENTS.forEach((type) => target.addEventListener(type, heard, { capture: true, passive: true }));

  return () => INTENT_EVENTS.forEach((type) => target.removeEventListener(type, heard, { capture: true }));
}
