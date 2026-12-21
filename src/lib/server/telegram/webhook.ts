import { z } from 'zod';
import { safeSecretEqual } from '../secret-compare';
import type { Update } from './router';

export const SECRET_HEADER = 'x-telegram-bot-api-secret-token';

const HTTP_OK = 200;
const HTTP_UNAUTHORIZED = 401;

export type WebhookDeps = { secret: string | undefined; handle: (update: Update) => Promise<void> };

const chat = z.object({ id: z.number() });
const user = z.object({ id: z.number() });

const UpdateShape = z.object({
  update_id: z.number(),
  message: z.object({ text: z.string().optional(), from: user.optional(), chat }).optional(),
  callback_query: z.object({ id: z.string(), from: user, data: z.string().optional(), message: z.object({ message_id: z.number(), chat }).optional() }).optional()
});

const parseUpdate = (body: unknown): Update | null => {
  const parsed = UpdateShape.safeParse(body);

  return parsed.success ? parsed.data : null;
};

export async function handleWebhook(request: Request, { secret, handle }: WebhookDeps): Promise<Response> {
  if (!safeSecretEqual(request.headers.get(SECRET_HEADER), secret)) {
    return new Response(null, { status: HTTP_UNAUTHORIZED });
  }

  const update = parseUpdate(await request.json().catch(() => null));
  if (update) {
    await handle(update);
  }

  return new Response(null, { status: HTTP_OK });
}
