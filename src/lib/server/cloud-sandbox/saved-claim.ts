import { randomUUID } from 'node:crypto';
import type { SavedStore, SavedWork } from './autosave';

export const CLAIM_MS = 180_000;
const TRIES = 12;
const PAUSE_MS = 40;
const LOOK_AGAIN_MS = 500;

export type Claim = { by: string; untilMs: number };

export class ClaimLost extends Error {
  constructor() {
    super('another save took over');
  }
}

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function change(store: SavedStore, projectId: string, next: (now: SavedWork | null) => SavedWork | null): Promise<SavedWork | null> {
  for (let attempt = 0; attempt < TRIES; attempt++) {
    const now = await store.get(projectId);
    const wanted = next(now);
    if (wanted === null) {
      return null;
    }
    if ((await store.put(projectId, wanted, now)) !== false) {
      return wanted;
    }

    await pause(PAUSE_MS * (attempt + Math.random()));
  }

  throw new Error('saved work kept changing');
}

async function take(store: SavedStore, projectId: string, seed: SavedWork): Promise<Claim | null> {
  const claim: Claim = { by: randomUUID(), untilMs: Date.now() + CLAIM_MS };
  const taken = await change(store, projectId, (now) => (now?.claim && now.claim.untilMs > Date.now() ? null : { ...(now ?? seed), claim }));

  return taken ? claim : null;
}

const release = (store: SavedStore, projectId: string, claim: Claim) => change(store, projectId, (now) => (now?.claim?.by === claim.by ? { ...now, claim: null } : null));

export async function changeAs(store: SavedStore, projectId: string, claim: Claim, next: (now: SavedWork) => SavedWork): Promise<void> {
  const changed = await change(store, projectId, (now) => (now?.claim?.by === claim.by ? next(now) : null));
  if (!changed) {
    throw new ClaimLost();
  }
}

export type Claiming = { store: SavedStore; projectId: string; seed: SavedWork; waitMs: number };

export async function underClaim<T>({ store, projectId, seed, waitMs }: Claiming, work: (claim: Claim) => Promise<T>): Promise<{ done: T } | null> {
  const giveUpAtMs = Date.now() + waitMs;
  let claim = await take(store, projectId, seed);
  while (!claim && Date.now() < giveUpAtMs) {
    await pause(LOOK_AGAIN_MS);
    claim = await take(store, projectId, seed);
  }
  if (!claim) {
    return null;
  }

  try {
    return { done: await work(claim) };
  } finally {
    await release(store, projectId, claim).catch(() => undefined);
  }
}
