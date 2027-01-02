import {
  DIRECT_STALL_MS,
  DIRECT_TOTAL_MS,
  DirectOutcome,
  askDirect as sendDirect,
  directBody,
  type DirectBlock,
  type DirectResult,
  type DirectTurn,
  type StreamFetch,
  type StreamReply
} from '../../../packages/direct-answer/src';
import type { Api } from '../transport/relay';

const PROJECT_HEADER = 'x-feega-project';
const DIRECT_PATH = '/api/v1/ai/direct';
const MESSAGES_PATH = '/api/v1/ai/v1/messages';
const DIRECT_MAX_WAITING = 20;
const NOT_FOUND = 404;

export { DirectOutcome };
export type { DirectBlock, DirectResult, DirectTurn, StreamFetch, StreamReply };

const carriesPictures = (turns: readonly DirectTurn[]): boolean =>
  turns.some((turn) => Array.isArray(turn.content) && turn.content.some((block) => block.type === 'image'));

export type DirectRequest = {
  api: Pick<Api, 'base' | 'token'>;
  project: string;
  turns: DirectTurn[];
  onText: (text: string) => void;
  stallMs?: number;
  totalMs?: number;
  send?: StreamFetch;
};

export const allAnswered = (waiting: { chat: string | null; reply?: string }[], chat: string | null = null): boolean =>
  waiting.length < DIRECT_MAX_WAITING && waiting.every((one) => one.chat === chat && one.reply !== undefined);

const defaultSend: StreamFetch = async (url, init) => {
  const { fetch } = await import('expo/fetch');

  return fetch(url, init);
};

export function askDirect({
  api,
  project,
  turns,
  onText,
  stallMs = DIRECT_STALL_MS,
  totalMs = DIRECT_TOTAL_MS,
  send = defaultSend
}: DirectRequest): Promise<DirectResult> {
  const headers = { authorization: `Bearer ${api.token}`, [PROJECT_HEADER]: project };
  const oldUrl = `${api.base}${MESSAGES_PATH}`;
  const withFallback: StreamFetch = async (url, init) => {
    const reply = await send(url, init);
    if (reply.status !== NOT_FOUND || carriesPictures(turns)) {
      return reply;
    }

    return send(oldUrl, { ...init, body: directBody(turns) });
  };

  return sendDirect({
    url: `${api.base}${DIRECT_PATH}`,
    headers,
    body: JSON.stringify({ turns }),
    onText,
    stallMs,
    totalMs,
    send: withFallback
  });
}
