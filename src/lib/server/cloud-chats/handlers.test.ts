import { json } from '@sveltejs/kit';
import { describe, expect, it } from 'vitest';
import { can, OrgAction, OrgRoleName, type OrgRole } from '$lib/org-roles';
import { createFakeStore } from './fake-store';
import { deleteChat, getChat, listChats, markMoved, putChat } from './handlers';
import type { AccessGate, ChatDeps } from './ports';
import { sealTurn } from './seal';

const KEY = 'test-cloud-chats-secret-key-0123456789';
const ORG_A = '10000000-0000-4000-8000-000000000001';
const ORG_B = '10000000-0000-4000-8000-000000000002';
const PROJ_A = '20000000-0000-4000-8000-000000000001';
const PROJ_A2 = '20000000-0000-4000-8000-000000000002';
const PROJ_PERSONAL = '20000000-0000-4000-8000-000000000003';
const PROJ_B = '20000000-0000-4000-8000-000000000004';
const CHAT_1 = '30000000-0000-4000-8000-000000000001';
const CHAT_2 = '30000000-0000-4000-8000-000000000002';
const CHAT_VIEWER = '30000000-0000-4000-8000-000000000003';
const ADA = '40000000-0000-4000-8000-000000000001';
const BOB = '40000000-0000-4000-8000-000000000002';
const VIEWER = '40000000-0000-4000-8000-000000000003';
const OUTSIDER = '40000000-0000-4000-8000-000000000004';

type FixtureUser = { id: string; roles: Record<string, OrgRole> };
type FixtureProject = { id: string; orgId: string; personalOf: string | null };

const USERS: Record<string, FixtureUser> = {
  'tok-ada': { id: ADA, roles: { [ORG_A]: OrgRoleName.Owner } },
  'tok-bob': { id: BOB, roles: { [ORG_A]: OrgRoleName.Developer } },
  'tok-viewer': { id: VIEWER, roles: { [ORG_A]: OrgRoleName.Viewer } },
  'tok-outsider': { id: OUTSIDER, roles: { [ORG_B]: OrgRoleName.Owner } }
};

const PROJECTS: Record<string, FixtureProject> = {
  [PROJ_A]: { id: PROJ_A, orgId: ORG_A, personalOf: null },
  [PROJ_A2]: { id: PROJ_A2, orgId: ORG_A, personalOf: null },
  [PROJ_PERSONAL]: { id: PROJ_PERSONAL, orgId: ORG_A, personalOf: ADA },
  [PROJ_B]: { id: PROJ_B, orgId: ORG_B, personalOf: null }
};

function setup(secret: string | null = KEY) {
  const fake = createFakeStore();
  const hidden = new Set<string>();
  let tick = 0;

  const gate: AccessGate = {
    async identify(request: Request) {
      const token = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
      const user = USERS[token];

      return user ? user.id : json({ error: 'unauthorized' }, { status: 401 });
    },
    async open(token: string, projectId: string, action: OrgAction) {
      const user = USERS[token];
      if (!user) {
        return json({ error: 'unauthorized' }, { status: 401 });
      }

      const project = PROJECTS[projectId];
      if (!project || hidden.has(projectId)) {
        return json({ error: 'project_not_found' }, { status: 404 });
      }

      if (project.personalOf && project.personalOf !== user.id) {
        return json({ error: 'project_not_found' }, { status: 404 });
      }

      const role = user.roles[project.orgId];
      if (!role) {
        return json({ error: 'project_not_found' }, { status: 404 });
      }

      if (!can(role, action)) {
        return json({ error: 'view_only' }, { status: 403 });
      }

      return { userId: user.id, role, project };
    }
  };

  const deps: ChatDeps = {
    key: () => secret ?? undefined,
    store: () => fake.store,
    pictures: () => fake.pictureStore,
    gate,
    now: () => new Date(Date.UTC(2027, 0, 1, 12, 0, tick++)).toISOString()
  };

  return { fake, deps, hide: (projectId: string) => hidden.add(projectId) };
}

function req(method: string, path: string, token: string, body?: unknown): Request {
  return new Request(`https://oh.feega.app${path}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      ...(body !== undefined ? { 'content-type': 'application/json' } : {})
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {})
  });
}

const listed = (deps: ChatDeps, project: string, token: string) => listChats(deps, req('GET', `/api/v1/cloud-chats?project=${project}`, token), new URL(`https://oh.feega.app/api/v1/cloud-chats?project=${project}`));

describe('cloud chats handlers', () => {
  it('answers 404 not_offered and writes nothing when CLOUD_CHATS_KEY is missing', async () => {
    const { fake, deps } = setup(null);

    const putRes = await putChat(deps, req('PUT', `/api/v1/cloud-chats/${CHAT_1}`, 'tok-ada', { project: PROJ_A, turns: [{ mid: 'm1', role: 'user', text: 'hi' }] }), CHAT_1);
    expect(putRes.status).toBe(404);
    expect(await putRes.json()).toEqual({ error: 'not_offered' });
    expect(fake.chats.size).toBe(0);

    const listRes = await listed(deps, PROJ_A, 'tok-ada');
    expect(listRes.status).toBe(404);
    expect(await listRes.json()).toEqual({ error: 'not_offered' });
  });

  it('stores encrypted turns, ignores duplicate (mid, role), and returns title and pending count', async () => {
    const { fake, deps } = setup();
    const longPrompt = 'a'.repeat(120);

    const first = await putChat(
      deps,
      req('PUT', `/api/v1/cloud-chats/${CHAT_1}`, 'tok-ada', {
        project: PROJ_A,
        agentName: 'claude',
        turns: [
          { mid: 'm1', role: 'user', text: longPrompt },
          { mid: 'm1', role: 'assistant', text: 'reply one' }
        ]
      }),
      CHAT_1
    );
    expect(first.status).toBe(200);
    expect(fake.turns[0].sealed.startsWith('v1.')).toBe(true);
    expect(fake.turns[0].sealed).not.toContain(longPrompt);

    const dup = await putChat(
      deps,
      req('PUT', `/api/v1/cloud-chats/${CHAT_1}`, 'tok-ada', {
        project: PROJ_A,
        turns: [{ mid: 'm1', role: 'user', text: 'different text' }]
      }),
      CHAT_1
    );
    expect(dup.status).toBe(200);
    expect(fake.turns).toHaveLength(2);

    const listRes = await listed(deps, PROJ_A, 'tok-ada');
    expect(listRes.status).toBe(200);
    const listBody = await listRes.json();
    expect(listBody.chats).toHaveLength(1);
    expect(listBody.chats[0].title).toBe('a'.repeat(80));
    expect(listBody.chats[0].pending).toBe(2);

    const getRes = await getChat(deps, req('GET', `/api/v1/cloud-chats/${CHAT_1}`, 'tok-ada'), CHAT_1);
    expect(getRes.status).toBe(200);
    const getBody = await getRes.json();
    expect(getBody.turns.map((turn: { text: string }) => turn.text)).toEqual([longPrompt, 'reply one']);
  });

  it('hides chats from another team with 404', async () => {
    const { deps } = setup();
    await putChat(deps, req('PUT', `/api/v1/cloud-chats/${CHAT_1}`, 'tok-ada', { project: PROJ_A, turns: [{ mid: 'm1', role: 'user', text: 'team a' }] }), CHAT_1);

    const getRes = await getChat(deps, req('GET', `/api/v1/cloud-chats/${CHAT_1}`, 'tok-outsider'), CHAT_1);
    expect(getRes.status).toBe(404);
    expect(await getRes.json()).toEqual({ error: 'not_found' });

    const listRes = await listed(deps, PROJ_A, 'tok-outsider');
    expect(listRes.status).toBe(404);
    expect(await listRes.json()).toEqual({ error: 'not_found' });
  });

  it('lists, reads, writes, moves and deletes only the chats of their author', async () => {
    const { fake, deps } = setup();
    await putChat(deps, req('PUT', `/api/v1/cloud-chats/${CHAT_1}`, 'tok-ada', { project: PROJ_A, agentName: 'claude', turns: [{ mid: 'm1', role: 'user', text: 'ada' }] }), CHAT_1);
    await putChat(deps, req('PUT', `/api/v1/cloud-chats/${CHAT_2}`, 'tok-bob', { project: PROJ_A, agentName: 'codex', turns: [{ mid: 'm1', role: 'user', text: 'bob' }] }), CHAT_2);

    const adaList = await (await listed(deps, PROJ_A, 'tok-ada')).json();
    const bobList = await (await listed(deps, PROJ_A, 'tok-bob')).json();
    expect(adaList.chats.map((chat: { id: string }) => chat.id)).toEqual([CHAT_1]);
    expect(bobList.chats.map((chat: { id: string }) => chat.id)).toEqual([CHAT_2]);

    expect((await getChat(deps, req('GET', `/api/v1/cloud-chats/${CHAT_2}`, 'tok-ada'), CHAT_2)).status).toBe(404);
    expect((await getChat(deps, req('GET', `/api/v1/cloud-chats/${CHAT_1}`, 'tok-bob'), CHAT_1)).status).toBe(404);

    const hijack = await putChat(deps, req('PUT', `/api/v1/cloud-chats/${CHAT_2}`, 'tok-ada', { project: PROJ_A, turns: [{ mid: 'm2', role: 'user', text: 'mine now' }] }), CHAT_2);
    expect(hijack.status).toBe(404);
    expect(fake.turns.filter((turn) => turn.chatId === CHAT_2)).toHaveLength(1);

    expect((await markMoved(deps, req('POST', `/api/v1/cloud-chats/${CHAT_2}/moved`, 'tok-ada', { machineChat: 'mc-1', mids: ['m1'] }), CHAT_2)).status).toBe(404);
    expect((await deleteChat(deps, req('DELETE', `/api/v1/cloud-chats/${CHAT_2}`, 'tok-ada'), CHAT_2)).status).toBe(404);
    expect(fake.chats.has(CHAT_2)).toBe(true);

    expect((await deleteChat(deps, req('DELETE', `/api/v1/cloud-chats/${CHAT_1}`, 'tok-bob'), CHAT_1)).status).toBe(404);
    expect((await deleteChat(deps, req('DELETE', `/api/v1/cloud-chats/${CHAT_1}`, 'tok-ada'), CHAT_1)).status).toBe(200);
    expect(fake.chats.has(CHAT_1)).toBe(false);
  });

  it('lets a viewer read no chat and refuses writes', async () => {
    const { fake, deps } = setup();
    await putChat(deps, req('PUT', `/api/v1/cloud-chats/${CHAT_1}`, 'tok-ada', { project: PROJ_A, turns: [{ mid: 'm1', role: 'user', text: 'visible' }] }), CHAT_1);
    fake.chats.set(CHAT_VIEWER, { id: CHAT_VIEWER, orgId: ORG_A, projectId: PROJ_A, createdBy: VIEWER, agentName: null, machineChat: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });

    expect((await listed(deps, PROJ_A, 'tok-viewer')).status).toBe(403);
    expect((await getChat(deps, req('GET', `/api/v1/cloud-chats/${CHAT_1}`, 'tok-viewer'), CHAT_1)).status).toBe(404);
    expect((await getChat(deps, req('GET', `/api/v1/cloud-chats/${CHAT_VIEWER}`, 'tok-viewer'), CHAT_VIEWER)).status).toBe(403);
    expect((await putChat(deps, req('PUT', `/api/v1/cloud-chats/${CHAT_1}`, 'tok-viewer', { project: PROJ_A, turns: [{ mid: 'm2', role: 'user', text: 'nope' }] }), CHAT_1)).status).toBe(403);
    expect((await markMoved(deps, req('POST', `/api/v1/cloud-chats/${CHAT_1}/moved`, 'tok-viewer', { machineChat: 'mc-1', mids: ['m1'] }), CHAT_1)).status).toBe(404);
  });

  it('hides personal space chats from other team members even if they can edit', async () => {
    const { deps } = setup();
    await putChat(deps, req('PUT', `/api/v1/cloud-chats/${CHAT_1}`, 'tok-ada', { project: PROJ_PERSONAL, turns: [{ mid: 'm1', role: 'user', text: 'private' }] }), CHAT_1);

    const getRes = await getChat(deps, req('GET', `/api/v1/cloud-chats/${CHAT_1}`, 'tok-bob'), CHAT_1);
    expect(getRes.status).toBe(404);

    const putRes = await putChat(deps, req('PUT', `/api/v1/cloud-chats/${CHAT_1}`, 'tok-bob', { project: PROJ_PERSONAL, turns: [{ mid: 'm2', role: 'user', text: 'nope' }] }), CHAT_1);
    expect(putRes.status).toBe(404);

    const ownerGet = await getChat(deps, req('GET', `/api/v1/cloud-chats/${CHAT_1}`, 'tok-ada'), CHAT_1);
    expect(ownerGet.status).toBe(200);
  });

  it('hides old chats when their author lost access to the project', async () => {
    const { deps, hide } = setup();
    await putChat(deps, req('PUT', `/api/v1/cloud-chats/${CHAT_1}`, 'tok-ada', { project: PROJ_A, turns: [{ mid: 'm1', role: 'user', text: 'old' }] }), CHAT_1);
    hide(PROJ_A);

    expect((await getChat(deps, req('GET', `/api/v1/cloud-chats/${CHAT_1}`, 'tok-ada'), CHAT_1)).status).toBe(404);
    expect((await listed(deps, PROJ_A, 'tok-ada')).status).toBe(404);
  });

  it('answers 404 when putting with a chat id belonging to another project', async () => {
    const { deps } = setup();
    await putChat(deps, req('PUT', `/api/v1/cloud-chats/${CHAT_1}`, 'tok-ada', { project: PROJ_A, turns: [{ mid: 'm1', role: 'user', text: 'orig' }] }), CHAT_1);

    const conflict = await putChat(deps, req('PUT', `/api/v1/cloud-chats/${CHAT_1}`, 'tok-ada', { project: PROJ_A2, turns: [{ mid: 'm2', role: 'user', text: 'hijack' }] }), CHAT_1);
    expect(conflict.status).toBe(404);
    expect(await conflict.json()).toEqual({ error: 'not_found' });
  });

  it('fails cleanly when ciphertext from another chat is placed into a row', async () => {
    const { fake, deps } = setup();
    await putChat(deps, req('PUT', `/api/v1/cloud-chats/${CHAT_1}`, 'tok-ada', { project: PROJ_A, turns: [{ mid: 'm1', role: 'user', text: 'one' }] }), CHAT_1);
    await putChat(deps, req('PUT', `/api/v1/cloud-chats/${CHAT_2}`, 'tok-ada', { project: PROJ_A, turns: [{ mid: 'm1', role: 'user', text: 'two' }] }), CHAT_2);

    const foreign = sealTurn('copied secret', KEY, { projectId: PROJ_A, chatId: CHAT_1, mid: 'm1', role: 'user' });
    const target = fake.turns.find((turn) => turn.chatId === CHAT_2)!;
    target.sealed = foreign;

    const getRes = await getChat(deps, req('GET', `/api/v1/cloud-chats/${CHAT_2}`, 'tok-ada'), CHAT_2);
    expect(getRes.status).toBe(500);
    const body = await getRes.text();
    expect(body).not.toContain('copied secret');
    expect(body).toContain('unreadable');
  });

  it('still lists the other chats when one title cannot be opened', async () => {
    const { fake, deps } = setup();
    await putChat(deps, req('PUT', `/api/v1/cloud-chats/${CHAT_1}`, 'tok-ada', { project: PROJ_A, turns: [{ mid: 'm1', role: 'user', text: 'one' }] }), CHAT_1);
    await putChat(deps, req('PUT', `/api/v1/cloud-chats/${CHAT_2}`, 'tok-ada', { project: PROJ_A, turns: [{ mid: 'm1', role: 'user', text: 'two' }] }), CHAT_2);
    fake.turns.find((turn) => turn.chatId === CHAT_1)!.sealed = 'v1.broken';

    const res = await listed(deps, PROJ_A, 'tok-ada');
    expect(res.status).toBe(200);
    expect((await res.json()).chats.map((chat: { title: string }) => chat.title).sort()).toEqual(['', 'two']);
  });

  it('saves pictures with the turn, returns them when reopening, and deletes them with the chat', async () => {
    const { fake, deps } = setup();
    const PICTURE = '50000000-0000-4000-8000-000000000001';
    await fake.pictureStore.insert({
      id: PICTURE,
      orgId: ORG_A,
      projectId: PROJ_A,
      authorId: ADA,
      mimeType: 'image/png' as never,
      sealed: 'v1.sealed',
      nowIso: '2027-01-01T11:00:00.000Z'
    });

    const putRes = await putChat(
      deps,
      req('PUT', `/api/v1/cloud-chats/${CHAT_1}`, 'tok-ada', {
        project: PROJ_A,
        turns: [
          { mid: 'm1', role: 'user', text: 'what is this?', pictures: [PICTURE] },
          { mid: 'm1:a', role: 'assistant', text: 'a shop' }
        ]
      }),
      CHAT_1
    );
    expect(putRes.status).toBe(200);

    const getRes = await getChat(deps, req('GET', `/api/v1/cloud-chats/${CHAT_1}`, 'tok-ada'), CHAT_1);
    const body = await getRes.json();
    expect(body.pictures).toBe(true);
    expect(body.turns[0].pictures).toEqual([{ id: PICTURE, mimeType: 'image/png' }]);

    const foreign = await putChat(deps, req('PUT', `/api/v1/cloud-chats/${CHAT_2}`, 'tok-bob', { project: PROJ_A, turns: [{ mid: 'm1', role: 'user', text: 'mine', pictures: [PICTURE] }] }), CHAT_2);
    expect(foreign.status).toBe(404);
    expect(await foreign.json()).toEqual({ error: 'not_found' });

    await deleteChat(deps, req('DELETE', `/api/v1/cloud-chats/${CHAT_1}`, 'tok-ada'), CHAT_1);
    expect(fake.pictures.size).toBe(0);
  });

  it('saves no turns when a picture cannot be attached in the same save', async () => {
    const { fake, deps } = setup();
    const PICTURE = '50000000-0000-4000-8000-000000000002';
    await fake.pictureStore.insert({
      id: PICTURE,
      orgId: ORG_A,
      projectId: PROJ_A,
      authorId: ADA,
      mimeType: 'image/png' as never,
      sealed: 'v1.sealed',
      nowIso: '2027-01-01T11:00:00.000Z'
    });
    const owned = fake.pictureStore.owned;
    fake.pictureStore.owned = async (ids, where) => {
      const rows = await owned(ids, where);
      fake.pictures.set(PICTURE, { ...fake.pictures.get(PICTURE)!, chatId: CHAT_2, mid: 'other', usedAt: '2027-01-01T11:30:00.000Z' });

      return rows;
    };

    const res = await putChat(
      deps,
      req('PUT', `/api/v1/cloud-chats/${CHAT_1}`, 'tok-ada', {
        project: PROJ_A,
        turns: [{ mid: 'm1', role: 'user', text: 'with picture', pictures: [PICTURE] }]
      }),
      CHAT_1
    );

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'not_found' });
    expect(fake.turns.filter((turn) => turn.chatId === CHAT_1)).toHaveLength(0);
  });

  it('creates no chat row when a picture cannot be attached on a new chat', async () => {
    const { fake, deps } = setup();
    const PICTURE = '50000000-0000-4000-8000-000000000003';
    await fake.pictureStore.insert({
      id: PICTURE,
      orgId: ORG_A,
      projectId: PROJ_A,
      authorId: ADA,
      mimeType: 'image/png' as never,
      sealed: 'v1.sealed',
      nowIso: '2027-01-01T11:00:00.000Z'
    });
    const owned = fake.pictureStore.owned;
    fake.pictureStore.owned = async (ids, where) => {
      const rows = await owned(ids, where);
      fake.pictures.set(PICTURE, { ...fake.pictures.get(PICTURE)!, chatId: CHAT_2, mid: 'other', usedAt: '2027-01-01T11:30:00.000Z' });

      return rows;
    };

    const res = await putChat(
      deps,
      req('PUT', `/api/v1/cloud-chats/${CHAT_1}`, 'tok-ada', {
        project: PROJ_A,
        turns: [{ mid: 'm1', role: 'user', text: 'with picture', pictures: [PICTURE] }]
      }),
      CHAT_1
    );

    expect(res.status).toBe(404);
    expect(fake.chats.has(CHAT_1)).toBe(false);
  });

  it('marks turns moved idempotently and enforces delete permissions', async () => {
    const { fake, deps } = setup();
    await putChat(deps, req('PUT', `/api/v1/cloud-chats/${CHAT_1}`, 'tok-bob', { project: PROJ_A, turns: [{ mid: 'm1', role: 'user', text: 'hello' }] }), CHAT_1);

    const move1 = await markMoved(deps, req('POST', `/api/v1/cloud-chats/${CHAT_1}/moved`, 'tok-bob', { machineChat: 'mc-42', mids: ['m1'] }), CHAT_1);
    expect(move1.status).toBe(200);
    const firstMovedAt = fake.turns[0].movedAt;
    expect(firstMovedAt).not.toBeNull();

    const move2 = await markMoved(deps, req('POST', `/api/v1/cloud-chats/${CHAT_1}/moved`, 'tok-bob', { machineChat: 'mc-42', mids: ['m1'] }), CHAT_1);
    expect(move2.status).toBe(200);
    expect(fake.turns[0].movedAt).toBe(firstMovedAt);

    expect((await deleteChat(deps, req('DELETE', `/api/v1/cloud-chats/${CHAT_1}`, 'tok-ada'), CHAT_1)).status).toBe(404);
    expect((await deleteChat(deps, req('DELETE', `/api/v1/cloud-chats/${CHAT_1}`, 'tok-bob'), CHAT_1)).status).toBe(200);
    expect(fake.chats.size).toBe(0);
  });
});
