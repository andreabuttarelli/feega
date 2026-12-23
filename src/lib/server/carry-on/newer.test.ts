import { afterEach, describe, expect, it } from 'vitest';
import { carryRefOf } from '../../../../packages/carry-on/src/ref';
import { gitGithub, type GitHub } from '../cloud-sandbox/testing/git-github';
import { From, newerWork } from './newer';

const REPO = 'acme/site';
const PERSON = '3f2a9c10-aaaa-4bbb-8ccc-123456789abc';
const OTHER_PERSON = '99999999-aaaa-4bbb-8ccc-123456789abc';
const HERE = 'laptop-0001';
const ELSEWHERE = 'desktop-0002';
const LONG_AGO = 0;

const hubs: GitHub[] = [];

afterEach(() => hubs.splice(0).forEach((hub) => hub.discard()));

function world() {
  const hub = gitGithub();
  hubs.push(hub);
  const base = hub.push({ 'a.txt': 'a\n', 'b.txt': 'b\n' });

  const work = async (ref: string, edits: Record<string, string | null>, from = base) => {
    const entries = await Promise.all(Object.entries(edits).map(async ([path, text]) => ({ path, mode: '100644', type: 'blob' as const, sha: text === null ? null : await hub.blob(REPO, Buffer.from(text).toString('base64')) })));
    const sha = await hub.commit(REPO, { message: 'work', tree: await hub.tree(REPO, await hub.baseTree(REPO, from), entries), parent: from });
    await hub.moveRef(REPO, ref, sha);

    return sha;
  };

  const ask = (over: Partial<Parameters<typeof newerWork>[1]> = {}) => ({ repo: REPO, person: PERSON, place: HERE, afterMs: LONG_AGO, cloud: null, ...over });

  return { hub, base, work, ask };
}

describe('work somewhere else that is newer than what this computer has', () => {
  it('offers what Cloud saved, as the files that differ from where it started', async () => {
    const { hub, base, work, ask } = world();
    const tip = await work('refs/feega/autosave/site-p1', { 'a.txt': 'cloud\n', 'new.txt': 'new\n', 'b.txt': null });

    const newer = await newerWork(hub, ask({ cloud: { baseSha: base, lastSha: tip } }));

    expect(newer).toMatchObject({ from: From.Cloud, base });
    expect(newer?.files.map((file) => file.path).sort()).toEqual(['a.txt', 'b.txt', 'new.txt']);
    expect(newer?.files.find((file) => file.path === 'b.txt')).toEqual({ path: 'b.txt', deleted: true });
    expect(Buffer.from((newer?.files.find((file) => file.path === 'a.txt') as { base64: string }).base64, 'base64').toString()).toBe('cloud\n');
  });

  it('offers the work another computer of the same person carried', async () => {
    const { hub, base, work, ask } = world();
    await work(carryRefOf({ person: PERSON, place: ELSEWHERE }), { 'a.txt': 'desktop\n' });

    const newer = await newerWork(hub, ask());

    expect(newer).toMatchObject({ from: From.Computer, base });
    expect(newer?.files.map((file) => file.path)).toEqual(['a.txt']);
  });

  it('never offers the own copy of this computer, nor work of somebody else', async () => {
    const { hub, work, ask } = world();
    await work(carryRefOf({ person: PERSON, place: HERE }), { 'a.txt': 'mine\n' });
    await work(carryRefOf({ person: OTHER_PERSON, place: ELSEWHERE }), { 'a.txt': 'theirs\n' });

    expect(await newerWork(hub, ask())).toBeNull();
  });

  it('offers nothing that is not newer than what the computer already saw', async () => {
    const { hub, base, work, ask } = world();
    const tip = await work('refs/feega/autosave/site-p1', { 'a.txt': 'cloud\n' });

    expect(await newerWork(hub, ask({ cloud: { baseSha: base, lastSha: tip }, afterMs: Date.now() + 60_000 }))).toBeNull();
  });

  it('picks the newest when Cloud and another computer both worked', async () => {
    const { hub, base, work, ask } = world();
    const cloud = await work('refs/feega/autosave/site-p1', { 'a.txt': 'cloud\n' });
    await new Promise((resolve) => setTimeout(resolve, 1100));
    await work(carryRefOf({ person: PERSON, place: ELSEWHERE }), { 'b.txt': 'desktop\n' });

    expect((await newerWork(hub, ask({ cloud: { baseSha: base, lastSha: cloud } })))?.from).toBe(From.Computer);
  });

  it('offers nothing when GitHub cannot be asked', async () => {
    const { hub, base, ask } = world();
    hub.fail.baseEntries = true;

    expect(await newerWork(hub, ask({ cloud: { baseSha: base, lastSha: base } }))).toBeNull();
  });
});
