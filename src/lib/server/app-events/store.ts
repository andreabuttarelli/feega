import { createHash } from 'node:crypto';

export type Subscription = { orgId: string; hostId: string; routineId: string; toolkit: string; slug: string; config: Record<string, unknown> };

export type HeldTrigger = { orgId: string; toolkit: string; slug: string; configKey: string; triggerId: string; connectedAccountId: string };

export type Attempt = { orgId: string; toolkit: string; slug: string; configKey: string };

export type Subscriber = { hookId: string; hostId: string; routineId: string };

export type AppEvent = { orgId: string; hookId: string; hostId: string; routineId: string; slug: string; toolkit: string; payload: unknown; dedupe: string; receivedAt: string };

export enum Queued {
  Queued = 'queued',
  Replayed = 'replayed'
}

export type AppStore = {
  subscriptions: (orgId: string) => Promise<Subscription[]>;
  replaceHost: (hostId: string, orgId: string, subscriptions: Subscription[]) => Promise<void>;
  triggers: (orgId: string) => Promise<HeldTrigger[]>;
  triggerById: (triggerId: string) => Promise<HeldTrigger | null>;
  addTrigger: (held: HeldTrigger) => Promise<void>;
  dropTrigger: (triggerId: string) => Promise<void>;
  attempts: (orgId: string) => Promise<Attempt[]>;
  noteAttempt: (attempt: Attempt) => Promise<void>;
  clearAttempt: (attempt: Attempt) => Promise<void>;
  subscribers: (held: HeldTrigger) => Promise<Subscriber[]>;
  orgs: () => Promise<string[]>;
  queue: (event: AppEvent) => Promise<Queued>;
};

const sorted = (value: unknown): unknown => (Array.isArray(value) ? value.map(sorted) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, each]) => [key, sorted(each)])) : value);

const KEY_CHARS = 16;

export const configKeyOf = (config: Record<string, unknown>): string => createHash('sha256').update(JSON.stringify(sorted(config))).digest('hex').slice(0, KEY_CHARS);
