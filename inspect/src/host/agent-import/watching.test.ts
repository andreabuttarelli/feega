import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { watchAgentSources } from './watching';

let dir = '';

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('watchAgentSources', () => {
  it('fires when a new agent file appears in the repo', async () => {
    dir = await mkdtemp(join(tmpdir(), 'feega-watch-'));
    const root = join(dir, 'repo');
    const home = join(dir, 'home');
    await mkdir(join(root, '.claude/agents'), { recursive: true });
    await mkdir(home);
    const changed = vi.fn();
    const watching = watchAgentSources(root, home, changed);

    await writeFile(join(root, '.claude/agents/new.md'), '---\nname: new\n---\nx');

    await vi.waitFor(() => expect(changed).toHaveBeenCalled());
    watching.dispose();
  });

  it('fires for a user-level folder and stays quiet for other files', async () => {
    dir = await mkdtemp(join(tmpdir(), 'feega-watch-'));
    const root = join(dir, 'repo');
    const home = join(dir, 'home');
    await mkdir(root);
    await mkdir(join(home, '.claude/agents'), { recursive: true });
    const changed = vi.fn();
    const watching = watchAgentSources(root, home, changed);

    await writeFile(join(root, 'notes.txt'), 'x');
    await new Promise((done) => setTimeout(done, 400));
    expect(changed).not.toHaveBeenCalled();

    await writeFile(join(home, '.claude/agents/g.md'), 'x');
    await vi.waitFor(() => expect(changed).toHaveBeenCalled());
    watching.dispose();
  });
});
