import type { SavedShot } from '../../../packages/boards/src/saved-picture';
import { readPictures, writePicture } from './boards-state.svelte';
import { calm } from './calm';

const SETTLE_MS = 1500;
const WEBP = 'image/webp';
const WEBP_PREFIX = `data:${WEBP}`;
const WEBP_QUALITY = 0.82;

export const pictures = $state<{ board: string | null; shots: Record<string, SavedShot>; busy: boolean }>({ board: null, shots: {}, busy: false });

const tried = new Set<string>();

const decoded = (png: string) =>
  new Promise<HTMLImageElement | null>((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = png;
  });

const dataUrlOf = (blob: Blob) =>
  new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(blob);
  });

async function webpOfShot(png: string): Promise<string | null> {
  const image = await decoded(png);
  if (!image) {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  canvas.getContext('2d')?.drawImage(image, 0, 0);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, WEBP, WEBP_QUALITY));

  return blob ? dataUrlOf(blob) : null;
}

export const savedOf = (board: string, id: string): SavedShot | null => (pictures.board === board ? (pictures.shots[id] ?? null) : null);

export async function loadPictures(board: string) {
  const reply = await readPictures(board);
  if (!reply.ok || !reply.shots) {
    return;
  }
  pictures.board = board;
  pictures.shots = reply.shots;
}

const wanting = (board: string, id: string): boolean => {
  const shot = savedOf(board, id);

  return shot !== null && (shot.picture === null || shot.older) && !tried.has(`${board}/${id}/${shot.stamp}`);
};

export const nextToPicture = <T extends { key: string; target: string | null }>(board: string, tiles: T[]): T | null => tiles.find((tile) => tile.target !== null && wanting(board, tile.key)) ?? null;

export function skipPicture(board: string, id: string) {
  tried.add(`${board}/${id}/${savedOf(board, id)?.stamp}`);
}

export async function keepPicture(board: string, id: string, photograph: () => Promise<string | null>) {
  const stamp = savedOf(board, id)?.stamp;
  if (!stamp) {
    return;
  }
  pictures.busy = true;
  try {
    skipPicture(board, id);
    const png = await photograph();
    await calm.rest();
    const webp = png ? await webpOfShot(png) : null;
    if (!webp?.startsWith(WEBP_PREFIX)) {
      return;
    }
    const reply = await writePicture(board, id, stamp, webp);
    if (reply.ok && pictures.board === board) {
      pictures.shots[id] = { stamp, picture: webp, older: false };
    }
  } finally {
    pictures.busy = false;
  }
}

export function whenIdle(work: () => void): () => void {
  let cancelled = false;
  const run = () => cancelled || work();
  const timer = setTimeout(async () => {
    await calm.rest();
    window.requestIdleCallback ? window.requestIdleCallback(run) : run();
  }, SETTLE_MS);

  return () => {
    cancelled = true;
    clearTimeout(timer);
  };
}
