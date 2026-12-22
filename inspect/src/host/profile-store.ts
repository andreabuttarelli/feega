import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { answersOf, type Answers } from '../../../src/lib/onboarding/profile';
import { feegaHome } from './feega-home';

export type ProfileFile = { answers: Answers | null; asks: number; askedAt: number | null; synced: boolean };

export type ProfileStore = {
  read: () => Promise<ProfileFile>;
  write: (file: ProfileFile) => Promise<unknown>;
};

const PROFILE_FILE = join('.feega', 'profile.json');

export const profilePath = (home: string = feegaHome()) => join(home, PROFILE_FILE);

export const emptyProfileFile = (): ProfileFile => ({ answers: null, asks: 0, askedAt: null, synced: false });

const countOf = (value: unknown): number => (Number.isInteger(value) && (value as number) >= 0 ? (value as number) : 0);

function parsed(raw: unknown): ProfileFile {
  const data = (raw ?? {}) as Record<string, unknown>;
  const answers = data.answers ? answersOf(data.answers as Record<string, unknown>) : null;

  return { answers, asks: countOf(data.asks), askedAt: typeof data.askedAt === 'number' ? data.askedAt : null, synced: data.synced === true };
}

export const memoryProfileStore = (initial: ProfileFile = emptyProfileFile()): ProfileStore => {
  let file = initial;

  return { read: async () => file, write: async (next) => void (file = next) };
};

export const fileProfileStore = (path: string = profilePath()): ProfileStore => ({
  read: async () => {
    try {
      return parsed(JSON.parse(readFileSync(path, 'utf8')));
    } catch {
      return emptyProfileFile();
    }
  },
  write: async (file) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify(file));
  }
});
