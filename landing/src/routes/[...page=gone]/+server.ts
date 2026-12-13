const GONE = 410;

export const prerender = false;

export const GET = () => new Response(null, { status: GONE, headers: { 'x-robots-tag': 'noindex' } });
