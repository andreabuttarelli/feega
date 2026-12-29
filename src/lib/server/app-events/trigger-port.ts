export type TriggerKey = { toolkit: string; slug: string; config: Record<string, unknown> };

export type CreatedTrigger = { triggerId: string; connectedAccountId: string };

export type ActiveTrigger = { triggerId: string; slug: string; connectedAccountId: string };

export type EventKind = { slug: string; name: string; description: string; config: unknown };

export enum TriggerFailure {
  NotConnected = 'not_connected',
  Unavailable = 'unavailable'
}

export class TriggerError extends Error {
  constructor(
    message: string,
    readonly kind: TriggerFailure
  ) {
    super(message);
  }
}

export type TriggerPort = {
  create: (orgId: string, key: TriggerKey) => Promise<CreatedTrigger>;
  remove: (triggerId: string) => Promise<void>;
  active: (connectedAccountIds: string[]) => Promise<ActiveTrigger[]>;
  kinds: (toolkits: string[]) => Promise<(EventKind & { toolkit: string })[]>;
  connected: (orgId: string) => Promise<string[]>;
  appName: (slug: string) => Promise<string>;
  connectors: (orgId: string) => Promise<Record<string, string[]>>;
  accounts: (orgId: string) => Promise<string[]>;
};
