import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { checkApiKeyWriteAccess, openOrg } from '$lib/server/cli-auth';
import { mayBill, orgBillingById, type OrgBilling } from '$lib/server/org-billing';
import type { Db } from '$lib/server/db/client';
import { isCloudInterval } from '$lib/cloud-pricing';
import { applyChange, ChangeRefusal, ChangeRefused, previewChange, SubscriptionChange, type ChangeRequest } from '$lib/server/subscription/manage';

const HTTP_BAD_REQUEST = 400;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const HTTP_BAD_GATEWAY = 502;

enum Step {
  Preview = 'preview',
  Apply = 'apply'
}

const STEPS: Record<Step, (db: Db, billing: OrgBilling, request: ChangeRequest) => Promise<Record<string, unknown>>> = {
  [Step.Preview]: async (db, billing, request) => ({ preview: await previewChange(db, billing, request) }),
  [Step.Apply]: async (db, billing, request) => {
    await applyChange(db, billing, request);

    return {};
  }
};

const STATUS_OF_REFUSAL: Record<ChangeRefusal, number> = {
  [ChangeRefusal.NoSubscription]: HTTP_CONFLICT,
  [ChangeRefusal.NoPrice]: HTTP_CONFLICT,
  [ChangeRefusal.BadChange]: HTTP_BAD_REQUEST
};

const CHANGES: readonly string[] = Object.values(SubscriptionChange);

const isStep = (value: string): value is Step => value in STEPS;

function requestOf(body: unknown): ChangeRequest | null {
  const { change, interval } = (body ?? {}) as { change?: string; interval?: unknown };
  if (!change || !CHANGES.includes(change)) {
    return null;
  }

  return { change: change as SubscriptionChange, interval: isCloudInterval(interval) ? interval : undefined };
}

export const POST: RequestHandler = async ({ request, params }) => {
  if (!isStep(params.step)) {
    return json({ error: 'not_found' }, { status: HTTP_NOT_FOUND });
  }

  const { call, error } = await openOrg(request);
  if (error) {
    return error;
  }

  const { supabase, user, orgId, apiKey } = call;
  const readOnly = checkApiKeyWriteAccess(apiKey);
  if (readOnly) {
    return readOnly;
  }

  const wanted = requestOf(await request.json().catch(() => null));
  if (!wanted) {
    return json({ error: 'invalid_input' }, { status: HTTP_BAD_REQUEST });
  }

  if (!(await mayBill(supabase, orgId, user.id))) {
    return json({ error: 'not_org_owner' }, { status: HTTP_FORBIDDEN });
  }

  const billing = await orgBillingById(supabase, orgId);
  if (!billing) {
    return json({ error: 'no_org_billing' }, { status: HTTP_NOT_FOUND });
  }

  try {
    return json({ ok: true, ...(await STEPS[params.step](supabase as unknown as Db, billing, wanted)) });
  } catch (e) {
    if (e instanceof ChangeRefused) {
      return json({ error: e.refusal }, { status: STATUS_OF_REFUSAL[e.refusal] });
    }
    console.error('[subscription] change failed', orgId, e);

    return json({ error: 'stripe_unavailable' }, { status: HTTP_BAD_GATEWAY });
  }
};
