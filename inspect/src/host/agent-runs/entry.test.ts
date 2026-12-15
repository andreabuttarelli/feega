import { describe, expect, it } from 'vitest';
import { agentEntry, type Entered } from './entry';

function setup(found: Record<string, { dir: string; agent: string }> = { abc12345: { dir: '/tree/abc12345', agent: 'Claude Code' } }) {
  const roots: (string | null)[] = [];
  const posts: (Entered | null)[] = [];
  let workspace = '/site';
  const entry = agentEntry({
    find: (id) => found[id] ?? null,
    where: () => workspace,
    useRoot: async (dir) => void (roots.push(dir), (workspace = dir ?? '/site')),
    post: (entered) => void posts.push(entered)
  });

  return { entry, roots, posts };
}

describe('entering an agent worktree', () => {
  it('moves the editor to the worktree and names the agent and a short id', async () => {
    const t = setup();

    await t.entry.enter('abc12345');

    expect(t.roots).toEqual(['/tree/abc12345']);
    expect(t.posts.at(-1)).toEqual({ run: 'abc12345', agent: 'Claude Code', label: 'abc1' });
  });

  it('goes back to where it came from', async () => {
    const t = setup();
    await t.entry.enter('abc12345');

    await t.entry.leave();

    expect(t.roots).toEqual(['/tree/abc12345', '/site']);
    expect(t.posts.at(-1)).toBeNull();
  });

  it('remembers the first place when it moves between two worktrees', async () => {
    const t = setup({ one: { dir: '/tree/one', agent: 'A' }, two: { dir: '/tree/two', agent: 'B' } });
    await t.entry.enter('one');
    await t.entry.enter('two');

    await t.entry.leave();

    expect(t.roots.at(-1)).toBe('/site');
  });

  it('ignores a run that has no worktree and a leave when not inside', async () => {
    const t = setup();

    await t.entry.enter('nope');
    await t.entry.leave();

    expect(t.roots).toEqual([]);
    expect(t.posts).toEqual([]);
  });

  it('leaves when the run it is inside disappears', async () => {
    const t = setup();
    await t.entry.enter('abc12345');

    await t.entry.listed(['other']);

    expect(t.roots.at(-1)).toBe('/site');
  });

  it('stays while the run is still listed', async () => {
    const t = setup();
    await t.entry.enter('abc12345');

    await t.entry.listed(['abc12345']);

    expect(t.roots).toEqual(['/tree/abc12345']);
  });
});
