import { Sent } from './carry';

export type Notice = { code: string; message: string; fixUrl: string | null };

export type SendResult = { sent: Sent; notice: Notice | null };

type Payload = { error?: string; message?: string; fixUrl?: string };

const HTTP_OK_MAX = 299;
const HTTP_NOT_FOUND = 404;

const SAID: Record<string, { sent: Sent }> = {
  plan_required: { sent: Sent.Refused },
  'no-write': { sent: Sent.Refused },
  protected: { sent: Sent.Refused },
  'too-big': { sent: Sent.Refused },
  'base-unknown': { sent: Sent.TryLater }
};

export function resultOf(status: number, payload: Payload): SendResult {
  if (status <= HTTP_OK_MAX) {
    return { sent: Sent.Saved, notice: null };
  }

  const said = payload.error ? SAID[payload.error] : undefined;
  if (said && payload.message) {
    return { sent: said.sent, notice: { code: payload.error as string, message: payload.message, fixUrl: payload.fixUrl ?? null } };
  }

  return { sent: status === HTTP_NOT_FOUND ? Sent.Refused : Sent.TryLater, notice: null };
}
