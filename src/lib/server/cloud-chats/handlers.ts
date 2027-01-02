import { json } from '@sveltejs/kit';
import { OrgAction } from '$lib/org-roles';
import {
  CHAT_LIST_LIMIT,
  CHAT_TITLE_MAX,
  CHAT_TURN_LIMIT,
  type ChatDeps,
  type ChatListRow,
  type ChatRow,
  type ChatStore,
  type NewChat,
  type ProjectAccess
} from './ports';
import { canBind } from './picture-ports';
import { openTurn, sealTurn } from './seal';
import { isUuid, parseMoved, parsePut } from './validate';

const BEARER = /^Bearer\s+/i;
const NO_STORE = { 'cache-control': 'private, no-store' };

const HTTP_OK = 200;
const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const HTTP_SERVER_ERROR = 500;

const answer = (body: Record<string, unknown>, status = HTTP_OK) => json(body, { status, headers: NO_STORE });
const notOffered = () => answer({ error: 'not_offered' }, HTTP_NOT_FOUND);
const notFound = () => answer({ error: 'not_found' }, HTTP_NOT_FOUND);
const unreadable = () => answer({ error: 'unreadable' }, HTTP_SERVER_ERROR);

function tokenOf(request: Request): string {
  const header = request.headers.get('authorization') ?? '';

  return BEARER.test(header) ? header.replace(BEARER, '') : '';
}

function hideNotFound(response: Response): Response {
  return response.status === HTTP_NOT_FOUND ? notFound() : response;
}

function chatView(chat: ChatRow) {
  return {
    id: chat.id,
    projectId: chat.projectId,
    agentName: chat.agentName,
    machineChat: chat.machineChat,
    createdBy: chat.createdBy,
    createdAt: chat.createdAt,
    updatedAt: chat.updatedAt
  };
}

async function readBody(request: Request): Promise<unknown> {
  return request.json().catch(() => null);
}

type OpenedChat = {
  secret: string;
  store: ChatStore;
  chat: ChatRow;
  access: ProjectAccess;
};

async function openById(deps: ChatDeps, request: Request, id: string, action: OrgAction): Promise<OpenedChat | Response> {
  const secret = deps.key();
  if (!secret) {
    return notOffered();
  }

  const who = await deps.gate.identify(request);
  if (who instanceof Response) {
    return who;
  }

  if (!isUuid(id)) {
    return notFound();
  }

  const store = deps.store();
  const chat = await store.find(id);
  if (!chat || chat.createdBy !== who) {
    return notFound();
  }

  const access = await deps.gate.open(tokenOf(request), chat.projectId, action);
  if (access instanceof Response) {
    return hideNotFound(access);
  }

  return { secret, store, chat, access };
}

function titleOf(row: ChatListRow, secret: string): string {
  if (!row.firstUser) {
    return '';
  }

  try {
    return openTurn(row.firstUser.sealed, secret, { projectId: row.projectId, chatId: row.id, mid: row.firstUser.mid, role: row.firstUser.role }).slice(0, CHAT_TITLE_MAX);
  } catch {
    return '';
  }
}

export async function listChats(deps: ChatDeps, request: Request, url: URL): Promise<Response> {
  const secret = deps.key();
  if (!secret) {
    return notOffered();
  }

  const projectId = url.searchParams.get('project') ?? '';
  const access = await deps.gate.open(tokenOf(request), projectId, OrgAction.Edit);
  if (access instanceof Response) {
    return hideNotFound(access);
  }

  const rows = await deps.store().list(access.project.id, access.userId, CHAT_LIST_LIMIT);
  const chats = rows.map((row) => ({
    id: row.id,
    title: titleOf(row, secret),
    agentName: row.agentName,
    machineChat: row.machineChat,
    createdBy: row.createdBy,
    updatedAt: row.updatedAt,
    pending: row.pending
  }));

  return answer({ chats, pictures: true });
}

export async function getChat(deps: ChatDeps, request: Request, id: string): Promise<Response> {
  const opened = await openById(deps, request, id, OrgAction.Edit);
  if (opened instanceof Response) {
    return opened;
  }

  const { secret, store, chat } = opened;
  const rows = await store.turns(chat.id, CHAT_TURN_LIMIT);
  const refs = await deps.pictures().forChat(chat.id);
  const byMid = new Map<string, { id: string; mimeType: string }[]>();
  for (const row of refs) {
    if (row.mid === null) {
      continue;
    }
    const at = byMid.get(row.mid) ?? [];
    at.push({ id: row.id, mimeType: row.mimeType });
    byMid.set(row.mid, at);
  }
  try {
    const turns = rows.map((turn) => ({
      mid: turn.mid,
      role: turn.role,
      text: openTurn(turn.sealed, secret, { projectId: chat.projectId, chatId: chat.id, mid: turn.mid, role: turn.role }),
      authorId: turn.authorId,
      createdAt: turn.createdAt,
      moved: turn.movedAt !== null,
      ...(byMid.has(turn.mid) && { pictures: byMid.get(turn.mid) })
    }));

    return answer({ chat: chatView(chat), turns, pictures: true });
  } catch {
    return unreadable();
  }
}

export async function putChat(deps: ChatDeps, request: Request, id: string): Promise<Response> {
  const secret = deps.key();
  if (!secret) {
    return notOffered();
  }

  const who = await deps.gate.identify(request);
  if (who instanceof Response) {
    return who;
  }

  if (!isUuid(id)) {
    return notFound();
  }

  const input = parsePut(await readBody(request));
  if (!input) {
    return answer({ error: 'invalid_body' }, HTTP_BAD_REQUEST);
  }

  const access = await deps.gate.open(tokenOf(request), input.project, OrgAction.Edit);
  if (access instanceof Response) {
    return hideNotFound(access);
  }

  const store = deps.store();
  const nowIso = deps.now();
  const existing = await store.find(id);
  if (existing && (existing.projectId !== access.project.id || existing.createdBy !== who)) {
    return notFound();
  }

  const pictureStore = deps.pictures();
  for (const turn of input.turns) {
    if (!turn.pictures?.length) {
      continue;
    }
    const projectId = existing?.projectId ?? access.project.id;
    const rows = await pictureStore.owned(turn.pictures, { projectId, authorId: access.userId });
    const byId = new Map(rows.map((row) => [row.id, row]));
    const allowed = new Set(turn.pictures);
    const bind = { chatId: id, mid: turn.mid, projectId, authorId: access.userId, nowIso };
    if (byId.size !== allowed.size || turn.pictures.some((one) => !byId.has(one) || !canBind(byId.get(one)!, bind))) {
      return notFound();
    }
  }

  const chat: NewChat = {
    id,
    orgId: existing?.orgId ?? access.project.orgId,
    projectId: existing?.projectId ?? access.project.id,
    createdBy: existing?.createdBy ?? access.userId,
    agentName: existing ? (input.agentName !== undefined ? input.agentName : existing.agentName) : (input.agentName ?? null),
    machineChat: existing ? (input.machineChat !== undefined ? input.machineChat : existing.machineChat) : (input.machineChat ?? null),
    nowIso
  };
  const turns = input.turns.map((turn) => ({
    chatId: chat.id,
    orgId: chat.orgId,
    mid: turn.mid,
    role: turn.role,
    authorId: access.userId,
    nowIso,
    sealed: sealTurn(turn.text, secret, { projectId: chat.projectId, chatId: chat.id, mid: turn.mid, role: turn.role }),
    ...(turn.pictures?.length && { pictures: turn.pictures })
  }));
  const saved = await store.put(chat, turns);
  if (!saved) {
    return notFound();
  }

  return answer({ id: chat.id, updatedAt: nowIso });
}

export async function markMoved(deps: ChatDeps, request: Request, id: string): Promise<Response> {
  const opened = await openById(deps, request, id, OrgAction.Edit);
  if (opened instanceof Response) {
    return opened;
  }

  const input = parseMoved(await readBody(request));
  if (!input) {
    return answer({ error: 'invalid_body' }, HTTP_BAD_REQUEST);
  }

  await opened.store.markMoved(opened.chat.id, input.machineChat, input.mids, deps.now());

  return answer({ ok: true });
}

export async function deleteChat(deps: ChatDeps, request: Request, id: string): Promise<Response> {
  const opened = await openById(deps, request, id, OrgAction.Edit);
  if (opened instanceof Response) {
    return opened;
  }

  await opened.store.remove(opened.chat.id);

  return answer({ ok: true });
}
