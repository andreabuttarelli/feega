import { AiState, type Rect } from '../messages';

export const QUICK_ASK_PLACEHOLDER = 'Ask the agent about this…';
export const QUICK_ASK_COPIED = 'No agent set up. Copied the prompt and selection for your own agent.';
export const QUICK_ASK_FAILED = 'Could not start the agent.';

const BAR_HEIGHT_PX = 40;
const GAP_PX = 8;

export enum Side {
  Above = 'above',
  Below = 'below'
}

export type Place = { centre: number; top: number; side: Side };

export function placeOf(box: Rect, scale: number, clearance: number): Place {
  const centre = (box.x + box.width / 2) * scale;
  const above = box.y * scale - clearance - BAR_HEIGHT_PX - GAP_PX;
  if (above >= 0) {
    return { centre, top: above, side: Side.Above };
  }

  return { centre, top: (box.y + box.height) * scale + GAP_PX, side: Side.Below };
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
