import { describe, expect, it, vi } from 'vitest';
import { Binding, type BoundProject } from './binding';
import { Access, cachedAccess, proven, type RepoAccess } from './repo-proof';

const WITH_REPO: BoundProject = { id: 'p1', repo: 'acme/shop', createdBy: 'ada' };
const WITHOUT_REPO: BoundProject = { id: 'p2', repo: null, createdBy: 'ada' };
const TEN_MINUTES_MS = 10 * 60 * 1000;

const answering = (access: Access): RepoAccess => vi.fn(async () => access);

describe('proven', () => {
  it('keeps a session bound when the server sees the host can push to the repo', async () => {
    expect(await proven(Binding.Bound, WITH_REPO, 'ada', answering(Access.Push))).toBe(Binding.Bound);
  });

  it.each([Access.Read, Access.None])('leaves a session unbound when the host access is %s', async (access) => {
    expect(await proven(Binding.Bound, WITH_REPO, 'ada', answering(access))).toBe(Binding.Unbound);
  });

  it('never upgrades a binding the claim already refused', async () => {
    const check = answering(Access.Push);

    expect(await proven(Binding.Mismatch, WITH_REPO, 'ada', check)).toBe(Binding.Mismatch);
    expect(await proven(Binding.Unbound, WITH_REPO, 'ada', check)).toBe(Binding.Unbound);
    expect(check).not.toHaveBeenCalled();
  });

  it('has nothing to prove for a project without a repo', async () => {
    const check = answering(Access.None);

    expect(await proven(Binding.Bound, WITHOUT_REPO, 'ada', check)).toBe(Binding.Bound);
    expect(check).not.toHaveBeenCalled();
  });

  it('asks about the project repo, not the one the host reported', async () => {
    const check = answering(Access.Push);

    await proven(Binding.Bound, WITH_REPO, 'ada', check);

    expect(check).toHaveBeenCalledWith('ada', 'acme/shop');
  });
});

describe('cachedAccess', () => {
  const clock = (start = 0) => {
    let now = start;

    return { now: () => now, advance: (ms: number) => (now += ms) };
  };

  it('asks once per user and repo within ten minutes, whatever the case', async () => {
    const time = clock();
    const check = answering(Access.Push);
    const cached = cachedAccess(check, { ttlMs: TEN_MINUTES_MS, now: time.now });

    await cached('ada', 'acme/shop');
    time.advance(TEN_MINUTES_MS - 1);
    await cached('ada', 'Acme/Shop');

    expect(check).toHaveBeenCalledTimes(1);
  });

  it('asks again after ten minutes', async () => {
    const time = clock();
    const check = answering(Access.Push);
    const cached = cachedAccess(check, { ttlMs: TEN_MINUTES_MS, now: time.now });

    await cached('ada', 'acme/shop');
    time.advance(TEN_MINUTES_MS);
    await cached('ada', 'acme/shop');

    expect(check).toHaveBeenCalledTimes(2);
  });

  it('does not share an answer between users', async () => {
    const check = vi.fn(async (userId: string) => (userId === 'ada' ? Access.Push : Access.None));
    const cached = cachedAccess(check, { ttlMs: TEN_MINUTES_MS, now: () => 0 });

    expect(await cached('ada', 'acme/shop')).toBe(Access.Push);
    expect(await cached('eve', 'acme/shop')).toBe(Access.None);
  });

  it('fails closed on an error and asks again next time', async () => {
    const check = vi.fn().mockRejectedValueOnce(new Error('github down')).mockResolvedValueOnce(Access.Push);
    const cached = cachedAccess(check, { ttlMs: TEN_MINUTES_MS, now: () => 0 });

    expect(await cached('ada', 'acme/shop')).toBe(Access.None);
    expect(await cached('ada', 'acme/shop')).toBe(Access.Push);
  });
});
