import { guarded } from '../page-effects';
import type { CanvasShotReply } from '../agents/canvas-shot';
import { ItemKind, type Board } from '../../../packages/boards/src/model';
import { MOUNT_STATUS } from './canvas-card';

const MOUNT_MEASURE = 'feega:mount:measure';
const MOUNT_FACTS = 'feega:mount:facts';
const READY = 'ready';
const FAILED = 'failed';
const TIMEOUT_MS = 15000;
const OFFSCREEN_PX = -100000;

export type FactsReply = { ok: true; width: number; height: number; facts: unknown[] } | { ok: false; reason: string };

export function measureAt(url: string, size: { w: number; h: number }, doc: Document = document, timeoutMs = TIMEOUT_MS): Promise<FactsReply> {
  return new Promise((resolve) => {
    const frame = guarded(doc.createElement('iframe'));
    frame.style.cssText = `position:fixed;left:${OFFSCREEN_PX}px;top:0;width:${size.w}px;height:${size.h}px;border:0;visibility:hidden`;
    const win = doc.defaultView!;
    const done = (reply: FactsReply) => {
      win.removeEventListener('message', heard);
      clearTimeout(timer);
      frame.remove();
      resolve(reply);
    };
    const heard = (event: MessageEvent) => {
      if (event.source !== frame.contentWindow) {
        return;
      }
      const data = event.data as { type?: string; status?: string; reason?: string; facts?: unknown[] } | null;
      if (data?.type === MOUNT_STATUS && data.status === READY) {
        frame.contentWindow?.postMessage({ type: MOUNT_MEASURE, width: size.w, height: size.h }, '*');
      }
      if (data?.type === MOUNT_STATUS && data.status === FAILED) {
        done({ ok: false, reason: String(data.reason ?? 'The frame did not render') });
      }
      if (data?.type === MOUNT_FACTS) {
        done({ ok: true, width: size.w, height: size.h, facts: data.facts ?? [] });
      }
    };
    const timer = setTimeout(() => done({ ok: false, reason: 'The frame did not finish rendering in time' }), timeoutMs);
    win.addEventListener('message', heard);
    frame.src = url;
    doc.body.append(frame);
  });
}

export async function boardFacts(board: Board | null, id: string | null, urlOf: (id: string) => string | null): Promise<CanvasShotReply> {
  const item = board?.items.find((one) => one.id === id);
  if (!item || item.kind !== ItemKind.Frame) {
    return { png: null, note: JSON.stringify({ ok: false, reason: 'This item is not a graphic frame' } satisfies FactsReply) };
  }
  const url = urlOf(item.id);
  const reply = url ? await measureAt(url, { w: item.w, h: item.h }) : { ok: false as const, reason: 'Start the app to measure this frame' };

  return { png: null, note: JSON.stringify(reply) };
}
