import { BOARDS_DIR, ItemKind } from './model';

export const PICTURES_DIR = 'pictures';
export const PICTURE_MAX_SIDE = 1600;
export const PICTURED_KINDS = new Set<ItemKind>([ItemKind.Frame, ItemKind.View, ItemKind.Component]);

const PICTURE_MAX_SCALE = 2;

export type SavedShot = { stamp: string; picture: string | null; older: boolean };

export const pictureFileOf = (id: string, stamp: string): string => `${id}.${stamp}.webp`;

const PICTURE_PATH = new RegExp(`(^|/)${PICTURES_DIR}(/|$)`);

export const isSavedPicture = (path: string): boolean => PICTURE_PATH.test(path);

export function stampOfFile(file: string, id: string): string | null {
  const [name, stamp, ext, ...rest] = file.split('.');

  return name === id && ext === 'webp' && rest.length === 0 ? stamp : null;
}

export function pictureOf(files: string[], board: string, id: string): { path: string; stamp: string } | null {
  const folder = `${BOARDS_DIR}/${board}/${PICTURES_DIR}/`;
  const found = files.flatMap((path) => {
    const stamp = path.startsWith(folder) ? stampOfFile(path.slice(folder.length), id) : null;

    return stamp ? [{ path, stamp }] : [];
  });

  return found[0] ?? null;
}

export const pictureScale = (width: number, height: number): number => Math.min(PICTURE_MAX_SCALE, PICTURE_MAX_SIDE / Math.max(width, height));

export enum Drawn {
  Live = 'live',
  Picture = 'picture',
  Nothing = 'nothing'
}

export type Sources = { live: boolean; picture: boolean };

const SOURCES: [Drawn, (has: Sources) => boolean][] = [
  [Drawn.Live, (has) => has.live],
  [Drawn.Picture, (has) => has.picture]
];

export const drawnFrom = (has: Sources): Drawn => SOURCES.find(([, there]) => there(has))?.[0] ?? Drawn.Nothing;
