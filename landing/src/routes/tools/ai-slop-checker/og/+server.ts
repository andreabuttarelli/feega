import { clampScore, renderOgPng } from '$lib/site/tools/slop/og-png';
import type { RequestHandler } from './$types';

export const prerender = false;

const YEAR_SECONDS = 31536000;

export const GET: RequestHandler = ({ url }) => {
  const png = renderOgPng(clampScore(url.searchParams.get('score')));

  return new Response(new Uint8Array(png), { headers: { 'content-type': 'image/png', 'cache-control': `public, max-age=${YEAR_SECONDS}, immutable` } });
};
