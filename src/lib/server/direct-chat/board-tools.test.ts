import { generateKeyPairSync } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { memorySaved } from '$lib/server/cloud-sandbox/autosave';
import { memoryCopies } from '$lib/server/cloud-sandbox/copy';
import { githubWrite } from '$lib/server/cloud-sandbox/github-write';
import { ProviderKind } from '$lib/server/cloud-sandbox/provider';
import { SandboxState } from '$lib/server/cloud-sandbox/states';
import type { Deps } from '$lib/server/cloud-sandbox/service';
import { githubAppRepo } from '$lib/server/mcp/github-repo';
import { FAKE_TOKEN, fakeGithub } from '$lib/server/web-boards/fake-github';
import { BoardAccess, runBoardTool, type BoardContext } from './board-tools';

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });

const PROJECT = '11111111-1111-1111-1111-111111111111';
const CLOCK_START = Date.UTC(2026, 11, 30);

let github: ReturnType<typeof fakeGithub>;
let saved: ReturnType<typeof memorySaved>;
let copies: ReturnType<typeof memoryCopies>;
let storeRow: Record<string, unknown> | null;
let shared: string | null;
let clock: number;
let users: number;

vi.mock('$env/dynamic/private', () => ({ env: {} }));
vi.mock('$lib/server/cloud-vm/config', () => ({ cloudSecret: () => 'secret', githubApp: () => null, realtimeOf: () => ({ url: '', key: '' }), roomJwtSecret: () => undefined }));
vi.mock('$lib/server/repos/orgs', () => ({ listMemberships: async () => [] }));
vi.mock('$lib/server/github-account/team-live', () => ({ liveTeamDeps: () => ({}), teamInstallationIds: async () => [] }));
vi.mock('$lib/server/cloud-sandbox/deps', () => ({ sandboxDeps: () => null }));

const snapshot = () =>
  githubAppRepo({
    appId: '1',
    privateKey,
    installUrl: '',
    settingsUrl: '',
    installationsOf: async () => [77],
    send: github.send
  }).snapshot({ orgId: 'org-1', repo: 'acme/shop', branch: 'main' });

const contextOf = (access = BoardAccess.Edit): BoardContext => {
  const deps = {
    saved,
    copies,
    github: async () => githubWrite({ token: async () => FAKE_TOKEN, send: github.send }),
    env: {},
    nowMs: () => ++clock,
    store: { byProject: async () => storeRow },
    shares: { hosting: async () => shared }
  } as unknown as Deps;

  return {
    project: { id: PROJECT, orgId: 'org-1', name: 'Shop', repo: 'acme/shop', branch: 'main', personalOf: null },
    userId: `user-${users++}`,
    access,
    deps,
    snapshot
  };
};

beforeEach(() => {
  github = fakeGithub({ 'src/app.ts': 'export const a = 1;' });
  saved = memorySaved();
  copies = memoryCopies(() => clock);
  storeRow = null;
  shared = null;
  clock = CLOCK_START;
  users = 0;
});

describe('board tools', () => {
  it('creates a board with two texts and reads it back', async () => {
    const ctx = contextOf();
    const created = await runBoardTool(ctx, 'board_create', { title: 'Ideas' });

    expect(created.isError).toBe(false);
    expect(created.changed).toBe(true);
    const board = (JSON.parse(created.content) as { board: { id: string } }).board.id;
    expect(board).toBe('ideas');

    const first = await runBoardTool(ctx, 'board_add', { board, kind: 'text', content: 'First idea' });
    const second = await runBoardTool(ctx, 'board_add', { board, kind: 'text', content: 'Second idea' });
    expect(first.isError).toBe(false);
    expect(second.isError).toBe(false);

    const read = await runBoardTool(ctx, 'board_read', { board });
    expect(read.isError).toBe(false);
    const found = JSON.parse(read.content) as { title: string; items: { content: string }[] };
    expect(found.title).toBe('Ideas');
    expect(found.items.map((item) => item.content)).toEqual(['First idea', 'Second idea']);
  });

  it('refuses a change when the project is open in Cloud', async () => {
    storeRow = { state: SandboxState.Running, provider: ProviderKind.Vercel };
    const ctx = contextOf();
    const result = await runBoardTool(ctx, 'board_create', { title: 'Busy' });

    expect(result.isError).toBe(false);
    expect(result.changed).toBe(false);
    expect(result.content).toContain('start_work');
    expect(await saved.get(PROJECT)).toBeNull();
  });

  it('refuses a change for a person who may not edit', async () => {
    const ctx = contextOf(BoardAccess.View);
    const result = await runBoardTool(ctx, 'board_create', { title: 'Nope' });

    expect(result.isError).toBe(true);
    expect(result.changed).toBe(false);
    expect(result.content).toContain('permission');
    expect(await saved.get(PROJECT)).toBeNull();
  });
});
