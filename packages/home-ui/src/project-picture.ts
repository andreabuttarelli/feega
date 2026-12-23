export enum PictureKind {
  Page = 'page',
  Board = 'board'
}

export enum Tint {
  Orange = 'orange',
  Blue = 'blue'
}

export type ProjectPicture = { url: string; kind: PictureKind };

const TINTS = [Tint.Orange, Tint.Blue] as const;
const HASH_MULTIPLIER = 31;
const MIX_SHIFT = 15;
const MIX_MULTIPLIER = 2246822519;
const NO_NAME = '•';

const POSITION: Record<PictureKind, string> = {
  [PictureKind.Page]: 'top',
  [PictureKind.Board]: 'center'
};

export const positionOf = (kind: PictureKind): string => POSITION[kind];

export function tintOf(seed: string): Tint {
  const hash = [...seed].reduce((sum, char) => (sum * HASH_MULTIPLIER + char.charCodeAt(0)) >>> 0, 0);
  const mixed = Math.imul(hash ^ (hash >>> MIX_SHIFT), MIX_MULTIPLIER) >>> 0;

  return TINTS[(mixed >>> MIX_SHIFT) % TINTS.length];
}

export function initialOf(name: string): string {
  const [first] = [...name.trim()];

  return first ? first.toLocaleUpperCase() : NO_NAME;
}
