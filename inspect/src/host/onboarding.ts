import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { Onboarding } from '../messages';
import { feegaHome } from './feega-home';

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

export type Greeting = { due: () => boolean; done: () => void };

export const fileGreeting = (path: string = onboardingPath()): Greeting => {
  const kept = (): { seen?: unknown; greeted?: unknown } => {
    try {
      return JSON.parse(readFileSync(path, 'utf8'));
    } catch {
      return {};
    }
  };

  return {
    due: () => stateOf(kept().seen) === Onboarding.Pending && !kept().greeted,
    done: () => {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, JSON.stringify({ ...kept(), greeted: true }));
    }
  };
};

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

export const seenOnboardingStore = (): OnboardingStore => ({ read: async () => Onboarding.Met, markSeen: async () => undefined });

const WELCOMED_DIR = join('.feega', 'welcomed');
const NAME_CHARS = 16;

export const personOnboardingStore = (root: string, userId: string): OnboardingStore => fileOnboardingStore(join(root, WELCOMED_DIR, createHash('sha256').update(userId).digest('hex').slice(0, NAME_CHARS)));
