import { FACE_COLORS, FEEGO_COLOR } from './colors';
import { FACES, type FaceSpec } from './features';
import { SHAPE_IDS } from './shapes';

export type FeegoLook = { shape: string; color: string; face: string };

export const CLASSIC_FACE = 'classic';
export const FEEGO_SEED = 1;

const CLASSIC: FaceSpec = { yaw: 0, roll: 0, features: [{ kind: 'capsule', x: -4.8, y: 0, w: 4, h: 8.8 }, { kind: 'capsule', x: 4.8, y: 0, w: 4, h: 8.8 }] };

export const FEEGO_FACES: Record<string, FaceSpec> = { [CLASSIC_FACE]: CLASSIC, ...FACES };

export const DEFAULT_FEEGO: FeegoLook = { shape: 'circle', color: FACE_COLORS[FEEGO_COLOR].base, face: CLASSIC_FACE };

const known = (value: unknown, choices: string[], fallback: string): string => (typeof value === 'string' && choices.includes(value) ? value : fallback);

export function parseFeego(raw: unknown): FeegoLook {
  const fields = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<FeegoLook>;

  return {
    shape: known(fields.shape, SHAPE_IDS, DEFAULT_FEEGO.shape),
    color: known(fields.color, FACE_COLORS.map((one) => one.base), DEFAULT_FEEGO.color),
    face: known(fields.face, Object.keys(FEEGO_FACES), DEFAULT_FEEGO.face)
  };
}

export const isDefaultFeego = (look: FeegoLook): boolean => look.shape === DEFAULT_FEEGO.shape && look.color === DEFAULT_FEEGO.color && look.face === DEFAULT_FEEGO.face;

const HASH_PRIME = 16777619;
const HASH_START = 2166136261;

export const hashOf = (text: string): number => [...text].reduce((hash, char) => Math.imul(hash ^ char.charCodeAt(0), HASH_PRIME) >>> 0, HASH_START);

const MIX_PRIME = 0x45d9f3b;

const mixed = (hash: number): number => {
  const spread = Math.imul(hash ^ (hash >>> 16), MIX_PRIME);

  return (spread ^ (spread >>> 16)) >>> 0;
};

const pickBy = <T>(choices: T[], text: string): T => choices[mixed(hashOf(text)) % choices.length];

export const lookForChat = (chat: string): FeegoLook => ({
  shape: pickBy(SHAPE_IDS, `shape:${chat}`),
  color: pickBy(FACE_COLORS, `color:${chat}`).base,
  face: pickBy(Object.keys(FEEGO_FACES), `face:${chat}`)
});
