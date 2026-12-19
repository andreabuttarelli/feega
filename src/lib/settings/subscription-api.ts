import { withOrg } from '$lib/api/client';
import { sendJson } from '$lib/dashboard/api';
import type { CloudIntervalName } from '$lib/cloud-pricing';
import type { SubscriptionChange } from '$lib/subscription';

const SUBSCRIPTION_API = '/api/v1/org/billing/subscription';

export type ChangeKind = { change: SubscriptionChange; interval?: CloudIntervalName };

export type ChangePreview = { from: number; to: number; currency: string; effectiveAt: string | null };

export type PreviewResult = { preview: ChangePreview; error?: undefined } | { error: string; preview?: undefined };

export type ApplyResult = { ok: true; error?: undefined } | { ok?: undefined; error: string };

const UNAVAILABLE = 'stripe_unavailable';

export async function previewOf(kind: ChangeKind): Promise<PreviewResult> {
  const sent = await sendJson(withOrg(`${SUBSCRIPTION_API}/preview`), 'POST', kind);

  return sent.ok && sent.body.preview ? { preview: sent.body.preview as ChangePreview } : { error: String(sent.body.error ?? UNAVAILABLE) };
}

export async function applyOf(kind: ChangeKind): Promise<ApplyResult> {
  const sent = await sendJson(withOrg(`${SUBSCRIPTION_API}/apply`), 'POST', kind);

  return sent.ok ? { ok: true } : { error: String(sent.body.error ?? UNAVAILABLE) };
}
