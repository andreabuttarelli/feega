import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PITCH_PDF_FILE, PITCH_PDF_STATIC } from '$lib/pitch/pitch';

export const prerender = true;

export function GET(): Response {
  const body = readFileSync(resolve(PITCH_PDF_STATIC));

  return new Response(body, { headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="${PITCH_PDF_FILE}"` } });
}
