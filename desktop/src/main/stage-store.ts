import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { StageCard, StagePicture, StageSpot } from '../../../inspect/src/webview/home/home-bridge';

const DIR = 'stages';
const VERSION = 2;
const JPEG_QUALITY = 82;
const MAX_SPOTS = 3;
const SHOT_TIMEOUT_MS = 500;

type Shot = { isEmpty: () => boolean; toJPEG: (quality: number) => Buffer };
type Camera = { capturePage: (rect: { x: number; y: number; width: number; height: number }) => Promise<Shot> };

const inTime = <T>(work: Promise<T>): Promise<T | null> => Promise.race([work, new Promise<null>((resolve) => setTimeout(() => resolve(null), SHOT_TIMEOUT_MS))]);

const isSpot = (value: unknown): value is StageSpot => ['x', 'y', 'w', 'h', 'left', 'top'].every((key) => Number.isFinite((value as Record<string, unknown> | null)?.[key]));

const spotsOf = (raw: unknown): StageSpot[] => (Array.isArray(raw) ? raw.filter(isSpot).slice(0, MAX_SPOTS) : []);

export function stageStore(userData: string) {
  const fileOf = (root: string) => join(userData, DIR, `${createHash('sha1').update(root).digest('hex')}.json`);

  let last: Promise<void> = Promise.resolve();

  const write = async (root: string, camera: Camera, key: unknown, raw: unknown): Promise<void> => {
    const cards: StageCard[] = [];
    for (const { x, y, w, h, left, top } of spotsOf(raw)) {
      const shot = await inTime(camera.capturePage({ x: left, y: top, width: w, height: h }));
      if (!shot) {
        return;
      }
      shot.isEmpty() || cards.push({ x, y, w, h, src: `data:image/jpeg;base64,${shot.toJPEG(JPEG_QUALITY).toString('base64')}` });
    }
    if (cards.length === 0 || typeof key !== 'string') {
      return;
    }
    const file = fileOf(root);
    await mkdir(join(userData, DIR), { recursive: true });
    await writeFile(`${file}.tmp`, JSON.stringify({ v: VERSION, key, cards }));
    await rename(`${file}.tmp`, file);
  };

  return {
    read: async (root: string): Promise<StagePicture | null> => {
      const saved = await readFile(fileOf(root), 'utf8').then((text) => JSON.parse(text) as Partial<StagePicture> & { v?: number }).catch(() => null);

      return saved?.v === VERSION && typeof saved.key === 'string' && Array.isArray(saved.cards) ? { key: saved.key, cards: saved.cards } : null;
    },
    keep: (root: string, camera: Camera, key: unknown, raw: unknown): void => {
      last = last.then(() => write(root, camera, key, raw)).catch(() => undefined);
    },
    settled: () => last
  };
}
