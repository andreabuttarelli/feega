import { afterEach, describe, expect, it, vi } from 'vitest';
import { Urgency, autosaveRefOf, autosaveTick, memorySaved, type Saving } from './autosave';
import { autosaveMachine } from './autosave-all';
import { Alert, tell } from './backstop';
import { memoryCopies } from './copy';
import type { SandboxRow } from './ledger-db';
import { pathsOf, placeOf, type Place } from './places';
import { gitGithub, type GitHub } from './testing/git-github';
import { realBox, type RealBox } from './testing/real-box';

const T0 = Date.UTC(2026, 11, 31, 10);
const ORG = '11111111-1111-4111-8111-111111111111';
const PROJECT_A = '11111111-1111-4111-8111-111111111111';
const PROJECT_B = '22222222-2222-4222-8222-222222222222';
const REPO_A = 'acme/a';
const REPO_B = 'acme/b';
const PLACE_A = placeOf(PROJECT_A, 4702);
const PLACE_B = placeOf(PROJECT_B, 4703);
const TICK_MS = 60_000;
const FENCE = 'FEEGA_FILE';

const boxes: RealBox[] = [];
const hubs: GitHub[] = [];

afterEach(() => {
  boxes.splice(0).forEach((box) => box.discard());
  hubs.splice(0).forEach((hub) => hub.discard());
});

async function commitOf(hub: GitHub, files: Record<string, string>, parent: string): Promise<string> {
  const entries = await Promise.all(
    Object.entries(files).map(async ([path, text]) => ({
      path,
      mode: '100644' as const,
      type: 'blob' as const,
      sha: await hub.blob('', Buffer.from(text).toString('base64'))
    }))
  );
  const tree = await hub.tree('', await hub.baseTree('', parent), entries);

  return hub.commit('', { message: 'base', tree, parent });
}

const writeFiles = (app: string, files: Record<string, string>): string[] =>
  Object.entries(files).flatMap(([path, text]) => [`mkdir -p "$(dirname ${app}/${path})"`, `cat > ${app}/${path} <<'${FENCE}'\n${text}${FENCE}`]);

async function seedPlace(box: RealBox, place: Place, files: Record<string, string>): Promise<void> {
  const app = pathsOf(place).app;

  await box.run(['mkdir -p ' + app, `cd ${app}`, 'git init -q', ...writeFiles(app, files), `touch ${pathsOf(place).files}`].join('\n'));
}

const edit = (box: RealBox, place: Place, path: string, text: string): Promise<string> => box.run(writeFiles(pathsOf(place).app, { [path]: text }).join('\n'));

const put = (box: RealBox, place: Place, path: string, text: string): Promise<string> =>
  box.run(`cat > ${pathsOf(place).app}/${path} <<'${FENCE}'\n${text}${FENCE}`);

async function world() {
  const box = realBox();
  boxes.push(box);
  const hub = gitGithub();
  hubs.push(hub);
  const store = memorySaved();
  const copies = memoryCopies(() => T0);
  const busy = new Set<string>();
  const empty = hub.push({});
  const baseA = await commitOf(hub, { 'a.txt': 'a0\n' }, empty);
  const baseB = await commitOf(hub, { 'b.txt': 'b0\n' }, empty);
  const projectA = { id: PROJECT_A, orgId: ORG, repo: REPO_A, baseSha: baseA, name: 'a' };
  const projectB = { id: PROJECT_B, orgId: ORG, repo: REPO_B, baseSha: baseB, name: 'b' };
  const tick = (project: typeof projectA, place: Place, nowMs: number, gh: GitHub = hub) =>
    autosaveTick({ run: box.run, gh, store, copies, busy, nowMs, urgency: Urgency.Now, project }, place);
  const row = { id: 'r1', orgId: ORG, projectId: PROJECT_A, repo: REPO_A, providerName: 'box-1', state: 'running', baseSha: baseA, deadlineAtMs: T0 } as SandboxRow;
  const savingB: Saving = { row, projectId: PROJECT_B, repo: REPO_B, place: PLACE_B, baseSha: baseB };

  return { box, hub, store, copies, busy, baseA, baseB, projectA, projectB, tick, row, savingB };
}

describe('saving two projects on one machine', () => {
  it('saves the first under its own project id, leaves the second untouched, then saves the second', async () => {
    const w = await world();
    await seedPlace(w.box, PLACE_A, { 'a.txt': 'a0\n' });
    await seedPlace(w.box, PLACE_B, { 'b.txt': 'b0\n' });
    await w.tick(w.projectA, PLACE_A, T0);
    await w.tick(w.projectB, PLACE_B, T0);

    await edit(w.box, PLACE_A, 'a.txt', 'a1\n');
    await w.tick(w.projectA, PLACE_A, T0 + TICK_MS);

    const savedA = (await w.store.get(PROJECT_A))!;
    const refA = autosaveRefOf(w.projectA);
    expect(savedA.lastSha).not.toBeNull();
    expect(w.hub.paths(savedA.lastSha!)).toEqual(['a.txt']);
    expect(w.hub.show(savedA.lastSha!, 'a.txt')?.toString()).toBe('a1\n');
    expect(w.hub.head(refA)).toBe(savedA.lastSha);
    expect((await w.store.get(PROJECT_B))?.lastSha ?? null).toBeNull();
    expect(await w.box.run(`cat ${pathsOf(PLACE_B).app}/b.txt`)).toBe('b0\n');

    await edit(w.box, PLACE_B, 'b.txt', 'b1\n');
    await w.tick(w.projectB, PLACE_B, T0 + 2 * TICK_MS);

    const savedB = (await w.store.get(PROJECT_B))!;
    const refB = autosaveRefOf(w.projectB);
    expect(savedB.lastSha).not.toBeNull();
    expect(w.hub.paths(savedB.lastSha!)).toEqual(['b.txt']);
    expect(w.hub.show(savedB.lastSha!, 'b.txt')?.toString()).toBe('b1\n');
    expect(w.hub.head(refB)).toBe(savedB.lastSha);
    expect(w.hub.head(refA)).toBe(savedA.lastSha);
    expect((await w.store.get(PROJECT_A))!.lastSha).toBe(savedA.lastSha);
  });

  it('saves a project given as a saving target even when the row belongs to another project', async () => {
    const w = await world();
    await seedPlace(w.box, PLACE_B, { 'b.txt': 'b0\n' });
    const provider = { run: async (_name: string, command: { args: string[] }) => ({ exitCode: 0, stderr: '', stdout: await w.box.run(command.args[1]) }) } as never;
    const deps = { provider, saved: w.store, copies: w.copies, github: async () => w.hub, nowMs: () => T0 };
    await autosaveMachine(deps, w.savingB, Urgency.Now);
    expect(await w.store.get(PROJECT_A)).toBeNull();
    expect((await w.store.get(PROJECT_B))?.baseSha).toBe(w.baseB);

    await put(w.box, PLACE_B, 'b.txt', 'b1\n');
    await autosaveMachine(deps, w.savingB, Urgency.Now);

    const savedB = (await w.store.get(PROJECT_B))!;
    expect(savedB.lastSha).not.toBeNull();
    expect(w.hub.paths(savedB.lastSha!)).toEqual(['b.txt']);
    expect(await w.store.get(PROJECT_A)).toBeNull();
  });

  it('a failing save of one does not mark the other saved or failed', async () => {
    const w = await world();
    await seedPlace(w.box, PLACE_A, { 'a.txt': 'a0\n' });
    await seedPlace(w.box, PLACE_B, { 'b.txt': 'b0\n' });
    await w.tick(w.projectA, PLACE_A, T0);
    await w.tick(w.projectB, PLACE_B, T0);
    await edit(w.box, PLACE_A, 'a.txt', 'a1\n');
    await edit(w.box, PLACE_B, 'b.txt', 'b1\n');
    const failingA = { ...w.hub, baseEntries: async (repo: string, sha: string) => (repo === REPO_A ? Promise.reject(new Error('down')) : w.hub.baseEntries(repo, sha)) };
    await w.tick(w.projectA, PLACE_A, T0 + TICK_MS, failingA);
    await w.tick(w.projectB, PLACE_B, T0 + TICK_MS);

    const failed = (await w.store.get(PROJECT_A))!;
    const saved = (await w.store.get(PROJECT_B))!;
    expect(failed.lastSha).toBeNull();
    expect(failed.autosave.failures).toBe(1);
    expect(saved.lastSha).not.toBeNull();
    expect(saved.autosave.failures).toBe(0);
    expect(saved.lastError).toBeNull();
  });

  it('names the project that was not saved, not the one of the machine', async () => {
    const w = await world();
    const alert = vi.fn(async (..._: unknown[]) => undefined);
    await tell({ saved: w.store, nowMs: () => T0, alert } as never, w.savingB, Alert.NotSaved);
    expect(alert.mock.calls[0]).toEqual([expect.objectContaining({ projectId: PROJECT_B, repo: w.savingB.repo, baseSha: w.baseB }), Alert.NotSaved]);
  });
});
