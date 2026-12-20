import { safeSecretEqual } from '../secret-compare';
import type { Update } from './router';

export const SECRET_HEADER = 'x-telegram-bot-api-secret-token';

const HTTP_OK = 200;
const HTTP_UNAUTHORIZED = 401;

export type WebhookDeps = { secret: string | undefined; handle: (update: Update) => Promise<void> };

const isUpdate = (body: unknown): body is Update => typeof (body as Update | null)?.update_id === 'number';

export async function handleWebhook(request: Request, { secret, handle }: WebhookDeps): Promise<Response> {
  if (!safeSecretEqual(request.headers.get(SECRET_HEADER), secret)) {
    return new Response(null, { status: HTTP_UNAUTHORIZED });
  }

  const body = await request.json().catch(() => null);
  if (isUpdate(body)) {
    await handle(body);
  }

  return new Response(null, { status: HTTP_OK });
}
