import { json } from '@sveltejs/kit';
import { describe, expect, it } from 'vitest';
import { can, OrgAction, OrgRoleName, type OrgRole } from '$lib/org-roles';
import { createFakeStore } from './fake-store';
import { getPicture, listPictures, uploadPicture } from './picture-handlers';
import type { AccessGate, ChatDeps } from './ports';

const KEY = 'test-cloud-chats-secret-key-0123456789';
const ORG = '10000000-0000-4000-8000-000000000001';
const PROJECT = '20000000-0000-4000-8000-000000000001';
const ADA = '40000000-0000-4000-8000-000000000001';
const BOB = '40000000-0000-4000-8000-000000000002';
const ADMIN = '40000000-0000-4000-8000-000000000003';
const PNGBYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const SVG = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');

type FixtureUser = { id: string; role: OrgRole };

const USERS: Record<string, FixtureUser> = {
  'tok-ada': { id: ADA, role: OrgRoleName.Owner },
  'tok-bob': { id: BOB, role: OrgRoleName.Developer },
  'tok-admin': { id: ADMIN, role: OrgRoleName.Admin },
  'tok-viewer': { id: ADA, role: OrgRoleName.Viewer }
};

function setup(secret: string | null = KEY) {
  const fake = createFakeStore();
  const gate: AccessGate = {
    async identify(request: Request) {
      const user = USERS[(request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')];

      return user ? user.id : json({ error: 'unauthorized' }, { status: 401 });
    },
    async open(token: string, projectId: string, action: OrgAction) {
      const user = USERS[token];
      if (!user) {
        return json({ error: 'unauthorized' }, { status: 401 });
      }
      if (projectId !== PROJECT) {
        return json({ error: 'project_not_found' }, { status: 404 });
      }
      if (!can(user.role, action)) {
        return json({ error: 'view_only' }, { status: 403 });
      }

      return { userId: user.id, role: user.role, project: { id: PROJECT, orgId: ORG, personalOf: null } };
    }
  };
  const deps: ChatDeps = {
    key: () => secret ?? undefined,
    store: () => fake.store,
    pictures: () => fake.pictureStore,
    gate,
    now: () => '2027-01-01T12:00:00.000Z'
  };

  return { fake, deps };
}

const req = (method: string, token: string, path: string, body?: BodyInit) =>
  new Request(`https://oh.feega.app${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(body instanceof Uint8Array ? { 'content-type': 'image/png' } : {}) },
    ...(body !== undefined ? { body } : {})
  });

const upload = async (deps: ChatDeps, token = 'tok-ada', bytes: Uint8Array = PNGBYTES) => {
  const request = req('POST', token, `/api/v1/cloud-pictures?project=${PROJECT}`, bytes as unknown as BodyInit);

  return uploadPicture(deps, request, new URL(request.url));
};

describe('cloud picture handlers', () => {
  it('is not offered without CLOUD_CHATS_KEY', async () => {
    const { deps, fake } = setup(null);
    const response = await upload(deps);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'not_offered' });
    expect(fake.pictures.size).toBe(0);
  });

  it('sniffs the real type and refuses SVG and oversized bodies', async () => {
    const { deps } = setup();

    const svg = await upload(deps, 'tok-ada', SVG);
    expect(svg.status).toBe(400);
    expect(await svg.json()).toEqual({ error: 'invalid_picture' });

    const huge = await upload(deps, 'tok-ada', new Uint8Array(4_500_001));
    expect(huge.status).toBe(413);
  });

  it('lets only the author read and list a picture with the same not found for others', async () => {
    const { deps } = setup();
    const uploaded = await (await upload(deps)).json();
    const id = uploaded.id as string;

    const read = await getPicture(deps, req('GET', 'tok-ada', `/api/v1/cloud-pictures/${id}`), id);
    expect(read.status).toBe(200);
    expect(read.headers.get('content-type')).toBe('image/png');
    expect([...new Uint8Array(await read.arrayBuffer())]).toEqual([...PNGBYTES]);

    for (const token of ['tok-bob', 'tok-admin']) {
      const response = await getPicture(deps, req('GET', token, `/api/v1/cloud-pictures/${id}`), id);
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ error: 'not_found' });
    }

    const listed = await listPictures(deps, req('GET', 'tok-ada', `/api/v1/cloud-pictures?project=${PROJECT}`), new URL(`https://oh.feega.app/api/v1/cloud-pictures?project=${PROJECT}`));
    const other = await listPictures(deps, req('GET', 'tok-bob', `/api/v1/cloud-pictures?project=${PROJECT}`), new URL(`https://oh.feega.app/api/v1/cloud-pictures?project=${PROJECT}`));
    expect(await listed.json()).toEqual({ pictures: true, ids: [id] });
    expect(await other.json()).toEqual({ pictures: true, ids: [] });
  });

  it('answers the same not found to a viewer who cannot list pictures', async () => {
    const { deps } = setup();
    await upload(deps);
    const url = new URL(`https://oh.feega.app/api/v1/cloud-pictures?project=${PROJECT}`);
    const viewer = await listPictures(deps, req('GET', 'tok-viewer', `/api/v1/cloud-pictures?project=${PROJECT}`), url);

    expect(viewer.status).toBe(404);
    expect(await viewer.json()).toEqual({ error: 'not_found' });
  });

  it('lets an author with view access read their picture', async () => {
    const { deps } = setup();
    const uploaded = await (await upload(deps)).json();
    const read = await getPicture(deps, req('GET', 'tok-viewer', `/api/v1/cloud-pictures/${uploaded.id}`), uploaded.id);

    expect(read.status).toBe(200);
    expect([...new Uint8Array(await read.arrayBuffer())]).toEqual([...PNGBYTES]);
  });
});
