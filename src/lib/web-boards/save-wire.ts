import { BOARDS_API, BoardsRefusal, type OpenBoard, type SaveAsk, type SavedBoard } from './types';

export enum Why {
  Later = 'later',
  SignedOut = 'signed-out',
  InCloud = 'in-cloud',
  NoRights = 'no-rights',
  Refused = 'refused',
  Gone = 'gone'
}

export type Outcome = { ok: true; saved: SavedBoard } | { ok: false; why: Why; item: string | null };

const WHY: Record<string, Why> = {
  [BoardsRefusal.Owned]: Why.InCloud,
  [BoardsRefusal.NotFound]: Why.Gone,
  project_not_found: Why.Gone,
  [BoardsRefusal.Invalid]: Why.Refused,
  [BoardsRefusal.Secret]: Why.Refused,
  [BoardsRefusal.TooLarge]: Why.Refused,
  view_only: Why.NoRights,
  read_only: Why.NoRights
};

const UNAUTHORIZED = 401;
const KEEPALIVE_CHARS = 20_000;
const JSON_BODY = { 'content-type': 'application/json' };

const whyOf = (response: Response | null, body: { error?: string } | null): Why => (response?.status === UNAUTHORIZED ? Why.SignedOut : (WHY[body?.error ?? ''] ?? Why.Later));

export const boardUrlOf = (project: string, board: string, path = ''): string => `${BOARDS_API}/${board}${path}?${new URLSearchParams({ project })}`;

export async function pushBoard(send: typeof fetch, project: string, board: string, ask: SaveAsk): Promise<Outcome> {
  const packed = JSON.stringify(ask);
  const response = await send(boardUrlOf(project, board), { method: 'PUT', headers: JSON_BODY, body: packed, keepalive: packed.length < KEEPALIVE_CHARS }).catch(() => null);
  const body = await response?.json().catch(() => null);
  if (response?.ok && body) {
    return { ok: true, saved: body as SavedBoard };
  }

  return { ok: false, why: whyOf(response, body), item: body?.item ?? null };
}

export async function readBoard(send: typeof fetch, project: string, board: string): Promise<OpenBoard | null> {
  const response = await send(boardUrlOf(project, board)).catch(() => null);

  return response?.ok ? await response.json().catch(() => null) : null;
}

export async function createBoard(send: typeof fetch, project: string, title: string): Promise<{ id: string; why: null } | { id: null; why: Why }> {
  const response = await send(`${BOARDS_API}?${new URLSearchParams({ project })}`, { method: 'POST', headers: JSON_BODY, body: JSON.stringify({ title }) }).catch(() => null);
  const body = await response?.json().catch(() => null);

  return response?.ok && body?.id ? { id: body.id, why: null } : { id: null, why: whyOf(response, body) };
}
