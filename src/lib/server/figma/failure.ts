import { json } from '@sveltejs/kit';
import { FigmaPortError } from './port';

const BAD_REQUEST = 400;
const BAD_GATEWAY = 502;
const NOT_CONNECTED = 409;
const RATE_LIMITED = 429;

const ANSWER_OF_STATUS: Record<number, { error: string; status: number }> = {
  [NOT_CONNECTED]: { error: 'not_connected', status: NOT_CONNECTED },
  [RATE_LIMITED]: { error: 'figma_rate_limited', status: RATE_LIMITED }
};

export function figmaFailure(error: unknown): Response {
  if (!(error instanceof FigmaPortError)) {
    throw error;
  }
  const answer = ANSWER_OF_STATUS[error.status];
  if (answer) {
    return json({ error: answer.error, ...(error.retryAfter !== undefined && { retryAfter: error.retryAfter }) }, { status: answer.status });
  }

  return json({ error: 'figma_unavailable', detail: error.status }, { status: error.status === BAD_REQUEST ? BAD_REQUEST : BAD_GATEWAY });
}
