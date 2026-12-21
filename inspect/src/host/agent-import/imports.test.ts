import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { loadAgents } from '../agent-files';
import { agentImports } from './imports';

const FIXTURES = fileURLToPath(new URL('../../../test/fixtures/agent-import', import.meta.url));

let dir = '';

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function setup() {
  dir = await mkdtemp(join(tmpdir(), 'feega-import-'));
  const root = join(dir, 'repo');
  const home = join(dir, 'home');
  await cp(join(FIXTURES, 'repo'), root, { recursive: true });
  await cp(join(FIXTURES, 'home'), home, { recursive: true });
  let ignored: string[] = [];

  return { root, home, imports: agentImports({ root, home, installed: () => ['claude', 'codex'], fallback: () => 'claude', ignored: { load: () => ignored, save: (refs) => void (ignored = refs) } }) };
}

const REVIEWER = '.claude/agents/reviewer.md';

describe('agentImports', () => {
  it('lists what was found, with the source app and scope', async () => {
    const { imports } = await setup();

    const found = await imports.found();

    expect(found.find((each) => each.ref === REVIEWER)).toMatchObject({ name: 'code-reviewer', app: 'claude-code', appLabel: 'Claude Code', scope: 'repo' });
    expect(found.find((each) => each.ref === '~/.claude/agents/global-helper.md')?.scope).toBe('user');
  });

  it('creates a Feega agent that points at the source and leaves the original alone', async () => {
    const { root, imports } = await setup();
    const before = await readFile(join(root, REVIEWER), 'utf8');

    await imports.add([REVIEWER]);

    const agents = await loadAgents(root);
    expect(agents).toMatchObject([{ slug: 'code-reviewer', source: REVIEWER, instructions: 'You review code changes.\nReport bugs first, style second.', provider: 'claude' }]);
    expect(await readFile(join(root, REVIEWER), 'utf8')).toBe(before);
  });

  it('stops listing what was imported', async () => {
    const { imports } = await setup();

    await imports.add([REVIEWER]);

    expect((await imports.found()).map((each) => each.ref)).not.toContain(REVIEWER);
  });

  it('remembers what was ignored', async () => {
    const { imports } = await setup();

    await imports.ignore([REVIEWER]);

    expect((await imports.found()).map((each) => each.ref)).not.toContain(REVIEWER);
  });

  it('lists the ignored ones apart and brings one back', async () => {
    const { imports } = await setup();
    await imports.ignore([REVIEWER]);

    expect((await imports.ignored()).map((each) => each.ref)).toEqual([REVIEWER]);

    await imports.restore([REVIEWER]);

    expect(await imports.ignored()).toEqual([]);
    expect((await imports.found()).map((each) => each.ref)).toContain(REVIEWER);
  });

  it('shows the full instructions, the model and the tools before importing', async () => {
    const { imports } = await setup();

    const reviewer = (await imports.found()).find((each) => each.ref === REVIEWER)!;

    expect(reviewer.prompt.length).toBeGreaterThan(20);
    expect(reviewer).toHaveProperty('tools');
    expect(reviewer).toHaveProperty('model');
  });

  it('does not import the same source twice', async () => {
    const { root, imports } = await setup();

    await imports.add([REVIEWER]);
    await imports.add([REVIEWER]);

    expect(await loadAgents(root)).toHaveLength(1);
  });

  it('updates the Feega agent when the source changes', async () => {
    const { root, imports } = await setup();
    await imports.add([REVIEWER]);

    await writeFile(join(root, REVIEWER), '---\nname: code-reviewer\ndescription: Reviews harder\n---\nNew prompt.\n');
    await imports.sync();

    expect(await loadAgents(root)).toMatchObject([{ slug: 'code-reviewer', role: 'Reviews harder', instructions: 'New prompt.' }]);
  });

  it('keeps an edit made in Feega until the source changes again', async () => {
    const { root, imports } = await setup();
    await imports.add([REVIEWER]);
    const [agent] = await loadAgents(root);
    await writeFile(join(root, '.feega/agents/code-reviewer.md'), (await readFile(join(root, '.feega/agents/code-reviewer.md'), 'utf8')).replace(agent.instructions, 'Mine.'));

    await imports.sync();

    expect((await loadAgents(root))[0].instructions).toBe('Mine.');
  });

  it('keeps the agent when its source is gone', async () => {
    const { root, imports } = await setup();
    await imports.add([REVIEWER]);

    await rm(join(root, REVIEWER));
    await imports.sync();

    expect(await loadAgents(root)).toHaveLength(1);
  });

  it('imports a mode of a multi-agent file by its ref', async () => {
    const { root, imports } = await setup();

    await imports.add(['.roomodes#docs-writer']);

    expect(await loadAgents(root)).toMatchObject([{ name: 'Docs Writer', source: '.roomodes#docs-writer' }]);
  });
});
