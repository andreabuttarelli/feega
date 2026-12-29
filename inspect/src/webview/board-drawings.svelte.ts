import { browserFrames, type Drawing } from '../../../packages/board-render/src/browser-frames';
import { BOARDS_DIR } from '../../../packages/boards/src/model';
import { boardRenderSource } from './board-render-source';
import { readSource } from './boards-state.svelte';

type Drawn = { stamp: string; epoch: number; document: string | null };

export const drawings = $state<{ made: Record<string, Drawn>; epoch: number; busy: boolean }>({ made: {}, epoch: 0, busy: false });

let draw: Drawing | null = null;

const keyOf = (board: string, id: string): string => `${board}/${id}`;

const pageNonce = (): string => document.querySelector<HTMLScriptElement>('script[nonce]')?.nonce || crypto.randomUUID();

const read = async (path: string): Promise<string | null> => {
  const reply = await readSource(path);

  return reply.ok ? (reply.source ?? null) : null;
};

export const drawingOf = (board: string, id: string): string | null => drawings.made[keyOf(board, id)]?.document ?? null;

export function needsDrawing(board: string, id: string, stamp: string): boolean {
  const made = drawings.made[keyOf(board, id)];

  return made?.stamp !== stamp || made.epoch !== drawings.epoch;
}

export const redrawFrames = () => drawings.epoch++;

export async function drawFrame(board: string, id: string, source: string, stamp: string) {
  const epoch = drawings.epoch;
  drawings.busy = true;
  try {
    draw ??= browserFrames({ compiler: boardRenderSource, read, nonce: pageNonce });
    drawings.made[keyOf(board, id)] = { stamp, epoch, document: await draw(`${BOARDS_DIR}/${board}/${source}`) };
  } finally {
    drawings.busy = false;
  }
}
