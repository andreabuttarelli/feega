import { AiState, type Rect } from '../messages';

export const QUICK_ASK_PLACEHOLDER = 'Ask the agent about this…';
export const QUICK_ASK_COPIED = 'No agent set up. Copied the prompt and selection for your own agent.';
export const QUICK_ASK_FAILED = 'Could not start the agent.';

const BAR_TOP_PX = 12;
const BAR_HEIGHT_PX = 40;

export type Connector = { y1: number; x2: number; y2: number };

export function connectorOf(box: Rect, scale: number): Connector | null {
  const y1 = BAR_TOP_PX + BAR_HEIGHT_PX;
  const y2 = box.y * scale;
  if (y2 <= y1) {
    return null;
  }

  return { y1, x2: (box.x + box.width / 2) * scale, y2 };
}

export function unionOf(boxes: Rect[]): Rect | null {
  if (boxes.length === 0) {
    return null;
  }
  const left = Math.min(...boxes.map((b) => b.x));
  const top = Math.min(...boxes.map((b) => b.y));
  const right = Math.max(...boxes.map((b) => b.x + b.width));
  const bottom = Math.max(...boxes.map((b) => b.y + b.height));

  return { x: left, y: top, width: right - left, height: bottom - top };
}

export const promptOf = (text: string, context: string | null): string => (context ? `${text}\n\n${context}` : text);

export enum Phase {
  Wait = 'wait',
  Send = 'send',
  Abandon = 'abandon'
}

export type Pending = { before: string | null; thread: string | null };

export type Shown = { chat: string | null; state: AiState };

export function phaseOf(pending: Pending, shown: Shown): { phase: Phase; thread: string | null } {
  const thread = pending.thread ?? (shown.chat !== null && shown.chat !== pending.before ? shown.chat : null);
  if (thread === null) {
    return { phase: Phase.Wait, thread };
  }
  if (shown.chat !== thread) {
    return { phase: Phase.Abandon, thread };
  }

  return { phase: shown.state === AiState.Ready ? Phase.Send : Phase.Wait, thread };
}
