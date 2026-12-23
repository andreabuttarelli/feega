export type PenpotLink = { base: string; fileId: string; boardId?: string };

export enum PenpotFailure {
  Refused = 'refused',
  NotFound = 'not-found',
  RateLimited = 'rate-limited',
  NotPenpot = 'not-penpot',
  Unreachable = 'unreachable',
  TooLarge = 'too-large'
}

export class PenpotError extends Error {
  constructor(readonly failure: PenpotFailure) {
    super(failure);
  }
}

const GET_FILE = '/api/rpc/command/get-file';
const READ_LIMIT_MS = 60_000;
export const MAX_FILE_BYTES = 64 * 1024 * 1024;
const JSON_TYPE = 'application/json';

const WEB_PROTOCOLS = ['https:', 'http:'];
const APP_PAGE = /\/(?:workspace|view)?\/?$/;
const UUID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const FILE_PARAM = new RegExp(`[?&]file-id=(${UUID})(?:&|$)`, 'i');
const BOARD_PARAM = new RegExp(`[?&]board-id=(${UUID})(?:&|$)`, 'i');
const FILE_PATH = new RegExp(`^#/(?:workspace|view)/${UUID}/(${UUID})`, 'i');

function webUrlOf(input: string): URL | null {
  const text = input.trim();
  if (!URL.canParse(text)) {
    return null;
  }

  const url = new URL(text);

  return WEB_PROTOCOLS.includes(url.protocol) ? url : null;
}

const baseOf = (url: URL) => `${url.origin}${url.pathname.replace(APP_PAGE, '')}`;

export function penpotInstanceOf(input: string): string | null {
  const url = webUrlOf(input);

  return url ? baseOf(url) : null;
}

export function penpotLinkOf(input: string): PenpotLink | null {
  const url = webUrlOf(input);
  const fileId = url && (FILE_PARAM.exec(url.search) ?? FILE_PARAM.exec(url.hash) ?? FILE_PATH.exec(url.hash))?.[1];
  if (!url || !fileId) {
    return null;
  }

  const boardId = (BOARD_PARAM.exec(url.search) ?? BOARD_PARAM.exec(url.hash))?.[1];

  return boardId ? { base: baseOf(url), fileId, boardId } : { base: baseOf(url), fileId };
}

const RATE_LIMITED = 429;

const FAILURE_OF_STATUS: Record<number, PenpotFailure> = {
  401: PenpotFailure.Refused,
  403: PenpotFailure.Refused,
  404: PenpotFailure.NotFound
};

export async function penpotFile({ base, fileId }: PenpotLink, key: string): Promise<unknown> {
  const response = await fetch(`${base}${GET_FILE}`, {
    method: 'POST',
    headers: { authorization: `Token ${key}`, accept: JSON_TYPE, 'content-type': JSON_TYPE },
    body: JSON.stringify({ id: fileId }),
    redirect: 'error',
    signal: AbortSignal.timeout(READ_LIMIT_MS)
  }).catch(() => {
    throw new PenpotError(PenpotFailure.Unreachable);
  });

  if (response.status === RATE_LIMITED) {
    throw new PenpotError(PenpotFailure.RateLimited);
  }
  if (!response.headers.get('content-type')?.includes(JSON_TYPE)) {
    throw new PenpotError(PenpotFailure.NotPenpot);
  }
  if (!response.ok) {
    throw new PenpotError(FAILURE_OF_STATUS[response.status] ?? PenpotFailure.Unreachable);
  }

  const text = await boundedText(response);

  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new PenpotError(PenpotFailure.Unreachable);
  }
}

async function boundedText(response: Response): Promise<string> {
  const announced = Number(response.headers.get('content-length'));
  if (announced > MAX_FILE_BYTES) {
    await response.body?.cancel();
    throw new PenpotError(PenpotFailure.TooLarge);
  }

  const decoder = new TextDecoder();
  const reader = response.body?.getReader();
  let text = '';
  let size = 0;

  try {
    while (reader) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }

      size += value.byteLength;
      if (size > MAX_FILE_BYTES) {
        await reader.cancel();
        throw new PenpotError(PenpotFailure.TooLarge);
      }
      text += decoder.decode(value, { stream: true });
    }
  } catch (error) {
    throw error instanceof PenpotError ? error : new PenpotError(PenpotFailure.Unreachable);
  }

  return text + decoder.decode();
}
