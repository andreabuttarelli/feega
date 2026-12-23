import { env } from '$env/dynamic/private';
import { aiDebitsSince, payingOrgs } from '$lib/server/ai-credits/ledger-db';
import { sandboxStore } from '$lib/server/cloud-sandbox/ledger-db';
import { sandboxDb } from '$lib/server/cloud-sandbox/service-db';
import { sendEmail } from '$lib/server/email';
import { globalCapsOf } from './global-cap';
import { spendGate, type SpendGate } from './global-gate';
import type { AlertPort } from './owner-alert';

const CACHE_MS = 60_000;

let shared: SpendGate | null = null;

export function globalGate(): SpendGate {
  shared ??= spendGate({
    caps: globalCapsOf(env),
    nowMs: Date.now,
    cacheMs: CACHE_MS,
    sources: { machines: (sinceMs) => sandboxStore(sandboxDb()).allSessionsSince(sinceMs), ai: aiDebitsSince, paidOrgs: () => payingOrgs(env.CREDITS_SANDBOX_ORG_IDS) }
  });

  return shared;
}

export function ownerAlertPort(): AlertPort {
  const store = sandboxStore(sandboxDb());

  return {
    to: env.OWNER_ALERT_EMAIL || null,
    alreadySent: async (kind, sinceMs) => (await store.reconcilesSince(sinceMs)).some((row) => row.action === kind),
    record: (kind, text) => store.recordReconcile({ action: kind, providerName: 'owner-alert', sandboxId: null, orgId: null, projectId: null, reason: text }, Date.now()),
    send: (mail) => sendEmail(mail)
  };
}
