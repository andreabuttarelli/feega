import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { Onboarding } from '../messages';
import { feegaHome } from './feega-home';
import { processAlive } from './process-tree';

const STATES = Object.values(Onboarding);

const stateOf = (value: unknown): Onboarding => STATES.find((state) => state === value) ?? Onboarding.Pending;

const furthest = (states: Onboarding[]): Onboarding => STATES[Math.max(...states.map((state) => STATES.indexOf(state)))];

export type OnboardingStore = {
  read: () => Promise<Onboarding>;
  markSeen: () => Promise<unknown>;
};

const GLOBAL_KEY = 'feegaInspect.onboarded';
const ONBOARDING_FILE = join('.config', 'feega', 'onboarding.json');

export const onboardingPath = (home: string = feegaHome()) => join(home, ONBOARDING_FILE);

export const memoryOnboardingStore = (): OnboardingStore => {
  let seen = Onboarding.Pending;
  return { read: async () => seen, markSeen: async () => void (seen = Onboarding.Met) };
};

export const globalStateOnboardingStore = (state: { get: (key: string) => unknown; update: (key: string, value: unknown) => PromiseLike<unknown> }): OnboardingStore => ({
  read: async () => stateOf(state.get(GLOBAL_KEY)),
  markSeen: () => Promise.resolve(state.update(GLOBAL_KEY, Onboarding.Met))
});

export const fileOnboardingStore = (path: string = onboardingPath()): OnboardingStore => ({
  read: async () => {
    try {
      return stateOf(JSON.parse(readFileSync(path, 'utf8')).seen);
    } catch {
      return Onboarding.Pending;
    }
  },
  markSeen: async () => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify({ seen: Onboarding.Met }));
  }
});

export const deviceOnboardingStore = (profile: OnboardingStore, path: string = onboardingPath()): OnboardingStore => {
  const device = fileOnboardingStore(path);

  return {
    read: async () => furthest(await Promise.all([device.read(), profile.read()])),
    markSeen: () => Promise.all([device.markSeen(), profile.markSeen()])
  };
};

export const eachProjectStore = ({ read, markSeen }: OnboardingStore): OnboardingStore => ({
  read: async () => {
    const state = await read();

    return state === Onboarding.Met ? Onboarding.Seen : state;
  },
  markSeen
});

export const seenOnboardingStore = (): OnboardingStore => ({ read: async () => Onboarding.Met, markSeen: async () => undefined });

const WELCOMED_DIR = join('.feega', 'welcomed');
const NAME_CHARS = 16;

const personName = (userId: string) => createHash('sha256').update(userId).digest('hex').slice(0, NAME_CHARS);

export const personOnboardingStore = (root: string, userId: string): OnboardingStore => fileOnboardingStore(join(root, WELCOMED_DIR, personName(userId)));

const LOCAL_PERSON = 'local';
const OWNER_ONLY_CREATE = 'wx';

type Release = () => void;

const ownerOf = (path: string): number => {
  try {
    return Number(readFileSync(path, 'utf8'));
  } catch {
    return 0;
  }
};

export const welcomeClaim = (stateDir: string, userId: string = LOCAL_PERSON) => (): Release | null => {
  const path = join(stateDir, `welcome-${personName(userId)}.claim`);
  const take = () => writeFileSync(path, String(process.pid), { flag: OWNER_ONLY_CREATE });
  const release = () => rmSync(path, { force: true });

  try {
    mkdirSync(stateDir, { recursive: true });
    if (!processAlive(ownerOf(path))) {
      release();
    }
    take();
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EEXIST' ? null : () => undefined;
  }

  return release;
};
