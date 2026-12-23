import { execFileSync } from 'node:child_process';
import { afterEach, describe, expect, it } from 'vitest';
import { QUIET_MS, TICK_MS, Verdict, autosaveTick, memorySaved, type TickContext } from './autosave';
import { AUTOSAVE_REF_PREFIX } from './save-out';
import { startPointOf } from './start-point';
import { gitGithub, type GitHub } from './testing/git-github';
import { realBox, type RealBox } from './testing/real-box';

const T0 = Date.UTC(2026, 11, 23, 17, 0, 0);
const PROJECT = { id: 'p1', orgId: 'org-1', repo: 'acme/site', name: 'Site' };
const BOARD = '.feega/boards/home/board.json';
const FLOW = '.feega/flows/onboarding.json';
const AGENT = '.feega/agents/designer.md';
const CHAT = '.feega/chats/chat-1.jsonl';

const boxes: RealBox[] = [];
const hubs: GitHub[] = [];

afterEach(() => {
  boxes.splice(0).forEach((box) => box.discard());
  hubs.splice(0).forEach((hub) => hub.discard());
});

const machine = () => {
  const box = realBox();
  boxes.push(box);

  return box;
};

const restoreFrom = (hub: GitHub, commit: string, box: RealBox) => {
  const archive = execFileSync('git', ['archive', commit], { cwd: hub.dir, maxBuffer: 100_000_000 });
  execFileSync('tar', ['-x', '-C', box.app], { input: archive });
};

describe('a machine stopped, removed and reopened', () => {
  it('brings back the board, flow, agent and code edit from the autosave ref, and leaves the chats where they were', async () => {
    const hub = gitGithub();
    hubs.push(hub);
    const base = hub.push({ 'index.html': '<h1>old</h1>\n' });
    const store = memorySaved();
    const first = machine();
    first.write('index.html', '<h1>old</h1>\n');
    first.markBaseline();
    const tick = (box: RealBox, nowMs: number): TickContext => ({ run: box.run, gh: hub, store, busy: new Set(), nowMs, project: { ...PROJECT, baseSha: base } });

    await autosaveTick(tick(first, T0));

    first.write('index.html', '<h1>new</h1>\n');
    first.write(BOARD, '{"cards":[1]}\n');
    first.write(FLOW, '{"steps":[1]}\n');
    first.write(AGENT, 'design\n');
    first.write(CHAT, '{"hi":1}\n');
    await autosaveTick(tick(first, T0 + TICK_MS));
    expect(await autosaveTick(tick(first, T0 + TICK_MS + QUIET_MS))).toBe(Verdict.Save);

    const saved = (await store.get(PROJECT.id))!;
    expect(saved.ref.startsWith(AUTOSAVE_REF_PREFIX)).toBe(true);
    expect(hub.head(saved.ref)).toBe(saved.lastSha);
    expect(hub.head()).toBe(base);

    const point = await startPointOf({ gh: hub, store, project: { id: PROJECT.id, repo: PROJECT.repo }, saved, headSha: base });
    expect(point).toMatchObject({ sha: base, resumeSha: saved.lastSha, clashes: [] });

    const reopened = machine();
    restoreFrom(hub, point.resumeSha!, reopened);

    expect(hub.show(point.resumeSha!, 'index.html')!.toString()).toBe('<h1>new</h1>\n');
    expect(hub.paths(point.resumeSha!)).toEqual(expect.arrayContaining([BOARD, FLOW, AGENT, 'index.html']));
    expect(hub.paths(point.resumeSha!)).not.toContain(CHAT);

    const again = memorySaved();
    await again.put(PROJECT.id, saved);
    const verdict = await autosaveTick({ run: reopened.run, gh: hub, store: again, busy: new Set(), nowMs: T0 + 10 * QUIET_MS, project: { ...PROJECT, baseSha: base } });
    expect(verdict).toBe(Verdict.Idle);
  });
});
