import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_AGENTS } from '../agents/agent-def';
import { loadAgents, removeAgent, saveAgent } from './agent-files';

let root = '';

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const fresh = async () => (root = await mkdtemp(join(tmpdir(), 'feega-agents-')));

describe('agent files', () => {
  it('seeds the defaults as files the first time', async () => {
    await fresh();

    const agents = await loadAgents(root);

    expect(agents.map((agent) => agent.name)).toEqual(DEFAULT_AGENTS.map((agent) => agent.name));
    expect((await readdir(join(root, '.feega', 'agents'))).sort()).toEqual(DEFAULT_AGENTS.map((agent) => `${agent.slug}.md`).sort());
  });

  it('does not bring back a default the user deleted', async () => {
    await fresh();
    await loadAgents(root);

    await removeAgent(root, 'copy-editor');

    expect((await loadAgents(root)).map((agent) => agent.slug)).not.toContain('copy-editor');
  });

  it('saves an edit to the markdown file so git and other agents see it', async () => {
    await fresh();
    await loadAgents(root);

    await saveAgent(root, { ...DEFAULT_AGENTS[0], instructions: 'Be blunt.' });

    expect(await readFile(join(root, '.feega', 'agents', 'ux-reviewer.md'), 'utf8')).toContain('Be blunt.');
    expect((await loadAgents(root)).find((agent) => agent.slug === 'ux-reviewer')?.instructions).toBe('Be blunt.');
  });

  it('skips files that are not agents', async () => {
    await fresh();
    await loadAgents(root);
    await writeFile(join(root, '.feega', 'agents', 'notes.md'), 'no front matter');

    expect((await loadAgents(root)).map((agent) => agent.slug)).not.toContain('notes');
  });

  it('refuses a slug that leaves the folder', async () => {
    await fresh();

    await expect(saveAgent(root, { ...DEFAULT_AGENTS[0], slug: '../evil' })).rejects.toThrow();
  });
});
