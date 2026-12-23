export enum OwnerKind {
  Hello = 'owner-hello',
  Ready = 'owner-ready',
  Refused = 'owner-refused',
  Enroll = 'owner-enroll',
  Enrolled = 'owner-enrolled',
  Challenge = 'owner-challenge',
  Proof = 'owner-proof'
}

export enum OwnerReply {
  Owner = 'owner',
  Refused = 'refused',
  Unreachable = 'unreachable'
}

export enum OwnerRefusal {
  NotConfigured = 'not-configured',
  NotSealed = 'not-sealed',
  Guest = 'guest',
  NotTheOwner = 'not-the-owner',
  Replayed = 'replayed'
}

export type OwnerAsk = { grant: string } | { userId: string };

export type OwnerAnswer = { reply: OwnerReply.Owner; userId: string; grantId?: string } | { reply: OwnerReply.Refused } | { reply: OwnerReply.Unreachable };

export type OwnerCheck = (ask: OwnerAsk) => Promise<OwnerAnswer>;

export const OWNER_RECHECK_MS = 15_000;
export const OWNER_MISSED_CHECKS = 4;
export const CLOSE_POLICY = 1008;

const GRANTS_KEPT = 1000;
const DELIVERIES_KEPT = 300;

export function grantLedger() {
  const used = new Set<string>();

  return {
    firstUse(grantId: string): boolean {
      if (used.has(grantId)) {
        return false;
      }

      used.add(grantId);
      used.size > GRANTS_KEPT && used.delete(used.values().next().value as string);

      return true;
    }
  };
}

export function deliveryLedger() {
  const seen = new Map<string, string[]>();

  return {
    firstDelivery(userId: string, cid: string): boolean {
      const kept = seen.get(userId) ?? [];
      if (kept.includes(cid)) {
        return false;
      }

      seen.set(userId, [...kept, cid].slice(-DELIVERIES_KEPT));

      return true;
    }
  };
}
