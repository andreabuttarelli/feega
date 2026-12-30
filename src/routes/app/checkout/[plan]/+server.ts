import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { PLANS_PATH } from '$lib/billing-path';

const SEE_OTHER = 303;
const SUBSCRIBE_API = '/api/v1/org/billing/credits-plan/subscribe';

export const GET: RequestHandler = async ({ params, url, fetch, locals }) => {
  const { session } = await locals.safeGetSession();
  const answer = await fetch(SUBSCRIBE_API, {
    method: 'POST',
    headers: { authorization: `Bearer ${session?.access_token ?? ''}`, 'content-type': 'application/json' },
    body: JSON.stringify({ plan: params.plan, currency: url.searchParams.get('currency') })
  });
  const link = answer.ok ? (await answer.json()).url : null;

  redirect(SEE_OTHER, link ?? PLANS_PATH);
};
