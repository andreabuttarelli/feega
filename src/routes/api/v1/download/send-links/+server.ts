import { createHash } from 'node:crypto';
import { z } from 'zod';
import type { RequestHandler } from './$types';
import { corsPreflight, withCors } from '$lib/server/api-cors';
import { downloadLinksEmailHtml, downloadLinksEmailSubject, downloadLinksEmailText, sendEmail } from '$lib/server/email';
import { dbRecentRequests, dbRecordRequest } from '$lib/server/download/requests-db';
import { dbSubscribe } from '$lib/server/updates/subscribers-db';

const NO_CONTENT = 204;
const BAD_REQUEST = 400;
const LANDING_ORIGINS = ['https://www.feega.app'];
const IP_SALT = 'feega-download-links-v1';
const MAX_PER_EMAIL = 1;
const MAX_PER_IP = 5;

const Body = z.object({ email: z.string().trim().toLowerCase().email().max(254), updates: z.boolean() });

const hashIp = (ip: string) => createHash('sha256').update(`${IP_SALT}:${ip}`).digest('hex');

async function sendLinks(email: string, ipHash: string) {
  const recent = await dbRecentRequests(email, ipHash);
  if (recent.byEmail >= MAX_PER_EMAIL || recent.byIp >= MAX_PER_IP) {
    return;
  }

  await dbRecordRequest(email, ipHash);
  await sendEmail({ to: email, subject: downloadLinksEmailSubject(), html: downloadLinksEmailHtml(), text: downloadLinksEmailText() });
}

export const OPTIONS: RequestHandler = ({ request }) => corsPreflight(request, LANDING_ORIGINS) ?? new Response(null, { status: NO_CONTENT });

export const POST: RequestHandler = async ({ request, getClientAddress }) => {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return withCors(request, new Response(null, { status: BAD_REQUEST }), LANDING_ORIGINS);
  }

  const { email, updates } = parsed.data;
  await sendLinks(email, hashIp(getClientAddress()));
  if (updates) {
    await dbSubscribe(email);
  }

  return withCors(request, new Response(null, { status: NO_CONTENT }), LANDING_ORIGINS);
};
