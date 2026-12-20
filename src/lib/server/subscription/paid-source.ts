import { entitlementsOf, grantsPaid, type Entitlements, type SubscriptionFacts } from './entitlements';

export enum PaidSource {
  Web = 'web',
  Store = 'store'
}

export enum Channel {
  Web = 'web',
  Store = 'store'
}

export type SourceFacts = Record<PaidSource, SubscriptionFacts | null>;

export type SourcedEntitlements = Entitlements & { source: PaidSource | null };

const SOURCE_PRIORITY: readonly PaidSource[] = [PaidSource.Web, PaidSource.Store];

const BLOCKING_SOURCE: Record<Channel, PaidSource> = {
  [Channel.Web]: PaidSource.Store,
  [Channel.Store]: PaidSource.Web
};

type Inputs = { sources: SourceFacts; freeWindowOpen: boolean; nowMs: number };

export function entitlementOfSources({ sources, freeWindowOpen, nowMs }: Inputs): SourcedEntitlements {
  const paying = SOURCE_PRIORITY.find((source) => sources[source] && grantsPaid(sources[source], nowMs)) ?? null;
  const reported = paying ?? SOURCE_PRIORITY.find((source) => sources[source]) ?? null;

  return { ...entitlementsOf({ facts: reported ? sources[reported] : null, freeWindowOpen, nowMs }), source: paying };
}

export function sellingBlockedBy(channel: Channel, sources: SourceFacts, nowMs: number): PaidSource | null {
  const blocking = BLOCKING_SOURCE[channel];
  const facts = sources[blocking];

  return facts && grantsPaid(facts, nowMs) ? blocking : null;
}
