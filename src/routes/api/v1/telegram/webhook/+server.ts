import { env } from '$env/dynamic/private';
import type { RequestHandler } from './$types';
import { handleUpdate } from '$lib/server/telegram/runtime';
import { handleWebhook } from '$lib/server/telegram/webhook';

export const POST: RequestHandler = ({ request }) => handleWebhook(request, { secret: env.TELEGRAM_WEBHOOK_SECRET, handle: handleUpdate });
