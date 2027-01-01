import {
  DIRECT_STALL_MS,
  DIRECT_TOTAL_MS,
  DirectOutcome,
  askDirect as sendDirect,
  directBody,
  type DirectResult,
  type DirectTurn,
  type StreamFetch,
  type StreamReply
} from '../../../packages/direct-answer/src';
import type { Api } from '../transport/relay';

const PROJECT_HEADER = 'x-feega-project';
const MESSAGES_PATH = '/api/v1/ai/v1/messages';
const DIRECT_MAX_WAITING = 20;

export { DirectOutcome };
export type { DirectResult, DirectTurn, StreamFetch, StreamReply };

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
  return sendDirect({
    url: `${api.base}${MESSAGES_PATH}`,
    headers: { authorization: `Bearer ${api.token}`, [PROJECT_HEADER]: project },
    body: directBody(turns),
    onText,
    stallMs,
    totalMs,
    send
  });
}
