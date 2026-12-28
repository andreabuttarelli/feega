import { FACES, type FaceSpec } from '../../../packages/faces/src';
import { AVATAR_FACES, type AvatarFace } from '../agents/avatar-look';

export { decalTransform } from '../../../packages/faces/src';

export type AvatarFaceSpec = FaceSpec;

export const AVATAR_FACE_SPECS = FACES as Record<AvatarFace, AvatarFaceSpec>;

export const GAZE_ARC = 4;
export const GAZE_REACH_PX = 260;

export const LOADING_FACE_CYCLE: AvatarFace[] = ['wide', 'happy', 'dot', 'smile', 'wink', 'visor', 'squint', 'curious'];

export const LOADING_FACE_MS = 2400;

export function loadingFaceAt(elapsedMs: number): AvatarFace {
  const step = Math.floor(Math.max(0, elapsedMs) / LOADING_FACE_MS) % LOADING_FACE_CYCLE.length;

  return LOADING_FACE_CYCLE[step];
}

export function cycleFaceAt(rest: AvatarFace, elapsedMs: number): AvatarFace {
  const step = Math.floor(Math.max(0, elapsedMs) / LOADING_FACE_MS);
  if (step === 0) {
    return rest;
  }
  const offset = AVATAR_FACES.indexOf(rest);

  return LOADING_FACE_CYCLE[(offset + step) % LOADING_FACE_CYCLE.length];
}
