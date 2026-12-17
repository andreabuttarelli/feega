import { redirect } from '@sveltejs/kit';
import { loadReport } from '$lib/server/slop';
import { DESIGN_SCORE_PATH } from '$lib/site/tools';
import { Outcome } from '$lib/site/tools/slop/outcome';
import type { PageServerLoad } from './$types';

export const prerender = false;

const SEE_OTHER = 303;

export const load: PageServerLoad = async ({ url, getClientAddress, setHeaders }) => {
  const data = await loadReport({ url, ip: getClientAddress(), setHeaders });

  if (data.result.outcome === Outcome.Idle) {
    redirect(SEE_OTHER, DESIGN_SCORE_PATH);
  }

  return data;
};
