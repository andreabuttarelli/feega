import { json } from '@sveltejs/kit';
import { can, OrgAction } from '$lib/org-roles';
import {
  CHAT_LIST_LIMIT,
  CHAT_TITLE_MAX,
  CHAT_TURN_LIMIT,
  type ChatDeps,
  type ChatListRow,
  type ChatPatch,
  type ChatRow,
  type ChatStore,
  type ProjectAccess
} from './ports';
import { openTurn, sealTurn } from './seal';
import { isUuid, parseMoved, parsePut } from './validate';

const BEARER = /^Bearer\s+/i;
const NO_STORE = { 'cache-control': 'private, no-store' };

const HTTP_OK = 200;
const HTTP_BAD_REQUEST = 400;
const HTTP_FORBIDDEN = 403;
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
  if (!chat) {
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
  const access = await deps.gate.open(tokenOf(request), projectId, OrgAction.View);
  if (access instanceof Response) {
    return hideNotFound(access);
  }

  const rows = await deps.store().list(access.project.id, CHAT_LIST_LIMIT);
  const chats = rows.map((row) => ({
    id: row.id,
    title: titleOf(row, secret),
    agentName: row.agentName,
    machineChat: row.machineChat,
    createdBy: row.createdBy,
    updatedAt: row.updatedAt,
    pending: row.pending
  }));

  return answer({ chats });
}

export async function getChat(deps: ChatDeps, request: Request, id: string): Promise<Response> {
  const opened = await openById(deps, request, id, OrgAction.View);
  if (opened instanceof Response) {
    return opened;
  }

  const { secret, store, chat } = opened;
  const rows = await store.turns(chat.id, CHAT_TURN_LIMIT);
  try {
    const turns = rows.map((turn) => ({
      mid: turn.mid,
      role: turn.role,
      text: openTurn(turn.sealed, secret, { projectId: chat.projectId, chatId: chat.id, mid: turn.mid, role: turn.role }),
      authorId: turn.authorId,
      createdAt: turn.createdAt,
      moved: turn.movedAt !== null
    }));

    return answer({ chat: chatView(chat), turns });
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
  if (existing && existing.projectId !== access.project.id) {
    return notFound();
  }

  let chat = existing;
  if (!chat) {
    chat = await store.create({
      id,
      orgId: access.project.orgId,
      projectId: access.project.id,
      createdBy: access.userId,
      agentName: input.agentName ?? null,
      machineChat: input.machineChat ?? null,
      nowIso
    });
    if (chat.projectId !== access.project.id) {
      return notFound();
    }
  } else {
    const patch: ChatPatch = { updatedAt: nowIso };
    if (input.agentName !== undefined) {
      patch.agentName = input.agentName;
    }
    if (input.machineChat !== undefined) {
      patch.machineChat = input.machineChat;
    }
    await store.touch(chat.id, patch);
  }

  const turns = input.turns.map((turn) => ({
    chatId: chat.id,
    orgId: chat.orgId,
    mid: turn.mid,
    role: turn.role,
    authorId: access.userId,
    sealed: sealTurn(turn.text, secret, { projectId: chat.projectId, chatId: chat.id, mid: turn.mid, role: turn.role })
  }));
  await store.append(turns);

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
  const opened = await openById(deps, request, id, OrgAction.View);
  if (opened instanceof Response) {
    return opened;
  }

  const { store, chat, access } = opened;
  const mayDelete = chat.createdBy === access.userId || can(access.role, OrgAction.ManageMembers);
  if (!mayDelete) {
    return answer({ error: 'forbidden' }, HTTP_FORBIDDEN);
  }

  await store.remove(chat.id);

  return answer({ ok: true });
}
