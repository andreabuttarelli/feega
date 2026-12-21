import { describe, expect, it } from 'vitest';
import type { AvatarFace } from '../agents/avatar-look';
import { avatarBeatAt, type AvatarBeat } from './avatar-faces';

const SEEDS = 300;
const STEPS = 40;
const PHASE_STARTS_MS = [0, 10000, 50000];
const SAD_LOOKING: readonly AvatarFace[] = ['sad', 'squint'];

function facesSeen(avoid?: readonly AvatarFace[]): Set<AvatarFace> {
  const seen = new Set<AvatarFace>();

  for (const elapsed of PHASE_STARTS_MS) {
    for (let seed = 0; seed < SEEDS; seed++) {
      let previous: AvatarBeat | null = null;
      for (let step = 0; step < STEPS; step++) {
        previous = avatarBeatAt(step, seed, elapsed, previous, avoid);
        seen.add(previous.face);
      }
    }
  }

  return seen;
}

describe('avatarBeatAt', () => {
  it('can show a squint when nothing is avoided', () => {
    expect(facesSeen().has('squint')).toBe(true);
  });

  it('never shows an avoided face', () => {
    const seen = facesSeen(SAD_LOOKING);

    for (const face of SAD_LOOKING) {
      expect(seen.has(face)).toBe(false);
    }
  });
});
