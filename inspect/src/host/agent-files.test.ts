import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_AGENTS, LEGACY_SEED, LEGACY_SEEDS, newAgent } from '../agents/agent-def';
import { AgentState } from '../agents/agent-state';
import { loadAgents, removeAgent, saveAgent, seedTeam, setAgentState, withTeam } from './agent-files';

let root = '';

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const fresh = async () => (root = await mkdtemp(join(tmpdir(), 'feega-agents-')));

describe('the team before the user acts', () => {
  it('lists the default team on the given provider and writes nothing', async () => {
    await fresh();

    const agents = await withTeam(root, 'codex');

    expect(agents.map((agent) => agent.slug).sort()).toEqual(DEFAULT_AGENTS.map((agent) => agent.slug).sort());
    expect(agents.every((agent) => agent.provider === 'codex')).toBe(true);
    expect(await readdir(root)).toEqual([]);
  });

  it('lists the user agents next to the team without writing', async () => {
    await fresh();
    await saveAgent(root, { slug: 'mine', name: 'Mine', role: 'r', provider: 'claude', instructions: 'i' });

    const agents = await withTeam(root, 'claude');

    expect(agents.map((agent) => agent.slug).sort()).toEqual([...DEFAULT_AGENTS.map((agent) => agent.slug), 'mine'].sort());
    expect(await readdir(join(root, '.feega', 'agents'))).toEqual(['mine.md']);
  });

  it('hides the old seeded agents without deleting their files', async () => {
    await fresh();
    await saveAgent(root, LEGACY_SEED);

    const agents = await withTeam(root, 'claude');

    expect(agents.map((agent) => agent.slug)).not.toContain(LEGACY_SEED.slug);
    expect(await readdir(join(root, '.feega', 'agents'))).toEqual([`${LEGACY_SEED.slug}.md`]);
  });

  it('lists only the files once the team was written', async () => {
    await fresh();
    await seedTeam(root, 'claude');
    await removeAgent(root, DEFAULT_AGENTS[1].slug);

    expect(await withTeam(root, 'claude')).toHaveLength(DEFAULT_AGENTS.length - 1);
  });

  it('lists nothing without a provider', async () => {
    await fresh();

    expect(await withTeam(root, null)).toEqual([]);
  });
});

describe('agent files', () => {
  it('seeds the whole team the first time, on the given provider', async () => {
    await fresh();

    const agents = await seedTeam(root, 'codex');

    expect(agents.map((agent) => agent.name).sort()).toEqual(['Designer', 'Developer', 'Growth', 'SEO & GEO']);
    expect(agents.every((agent) => agent.provider === 'codex')).toBe(true);
    expect((await readdir(join(root, '.feega', 'agents'))).filter((name) => name.endsWith('.md')).sort()).toEqual(DEFAULT_AGENTS.map((agent) => `${agent.slug}.md`).sort());
  });

  it('replaces the old seeded agent with the team', async () => {
    await fresh();
    await saveAgent(root, LEGACY_SEED);

    const agents = await seedTeam(root, 'claude');

    expect(agents.map((agent) => agent.slug)).not.toContain(LEGACY_SEED.slug);
    expect(agents).toHaveLength(DEFAULT_AGENTS.length);
  });

  it('replaces the old four-agent seed and an untouched blank agent with the team', async () => {
    await fresh();
    await Promise.all([...LEGACY_SEEDS, newAgent([])].map((agent) => saveAgent(root, agent)));

    const agents = await seedTeam(root, 'claude');

    expect(agents.map((agent) => agent.slug).sort()).toEqual(DEFAULT_AGENTS.map((agent) => agent.slug).sort());
  });

  it('adds the team next to an edited old agent, and drops the untouched ones', async () => {
    await fresh();
    await Promise.all(LEGACY_SEEDS.map((agent, i) => saveAgent(root, i === 0 ? { ...agent, instructions: 'mine' } : agent)));

    const agents = await seedTeam(root, 'claude');

    expect(agents.map((agent) => agent.slug).sort()).toEqual([...DEFAULT_AGENTS.map((agent) => agent.slug), LEGACY_SEEDS[0].slug].sort());
  });

  it('drops an untouched old seed that came back after the team was added', async () => {
    await fresh();
    await seedTeam(root, 'claude');
    await saveAgent(root, LEGACY_SEED);

    const agents = await seedTeam(root, 'claude');

    expect(agents.map((agent) => agent.slug)).not.toContain(LEGACY_SEED.slug);
    expect(agents).toHaveLength(DEFAULT_AGENTS.length);
  });

  it('keeps an edited old seed after the team was added', async () => {
    await fresh();
    await seedTeam(root, 'claude');
    await saveAgent(root, { ...LEGACY_SEED, instructions: 'Mine.' });

    const agents = await seedTeam(root, 'claude');

    expect(agents.map((agent) => agent.slug)).toContain(LEGACY_SEED.slug);
  });

  it('adds the team only once, so a team agent the user deletes stays deleted', async () => {
    await fresh();
    await seedTeam(root, 'claude');
    await removeAgent(root, DEFAULT_AGENTS[1].slug);

    const agents = await seedTeam(root, 'claude');

    expect(agents).toHaveLength(DEFAULT_AGENTS.length - 1);
  });

  it('keeps an old seeded agent the user edited, next to the team', async () => {
    await fresh();
    await saveAgent(root, { ...LEGACY_SEED, instructions: 'Mine.' });

    const agents = await seedTeam(root, 'claude');

    expect(agents.map((agent) => agent.slug)).toContain(LEGACY_SEED.slug);
    expect(agents).toHaveLength(DEFAULT_AGENTS.length + 1);
  });

  it("keeps the user's own agents and adds the team next to them", async () => {
    await fresh();
    await saveAgent(root, { slug: 'mine', name: 'Mine', role: 'r', provider: 'claude', instructions: 'i' });

    const agents = await seedTeam(root, 'claude');

    expect(agents.map((agent) => agent.slug).sort()).toEqual([...DEFAULT_AGENTS.map((agent) => agent.slug), 'mine'].sort());
  });

  it('does not seed without a provider', async () => {
    await fresh();

    expect(await seedTeam(root, null)).toEqual([]);
  });

  it('does not bring back an agent the user deleted', async () => {
    await fresh();
    const [seeded] = await seedTeam(root, 'claude');
    await Promise.all(DEFAULT_AGENTS.map((agent) => removeAgent(root, agent.slug)));
    expect(seeded).toBeDefined();

    expect(await seedTeam(root, 'claude')).toEqual([]);
  });

  it('saves an edit to the markdown file so git and other agents see it', async () => {
    await fresh();
    await saveAgent(root, DEFAULT_AGENTS[0]);

    await saveAgent(root, { ...DEFAULT_AGENTS[0], instructions: 'Be blunt.' });

    expect(await readFile(join(root, '.feega', 'agents', 'designer.md'), 'utf8')).toContain('Be blunt.');
    expect((await loadAgents(root)).find((agent) => agent.slug === 'designer')?.instructions).toBe('Be blunt.');
  });

  it('skips files that are not agents', async () => {
    await fresh();
    await saveAgent(root, DEFAULT_AGENTS[0]);
    await writeFile(join(root, '.feega', 'agents', 'notes.md'), 'no front matter');

    expect((await loadAgents(root)).map((agent) => agent.slug)).not.toContain('notes');
  });

  it('refuses a slug that leaves the folder', async () => {
    await fresh();

    await expect(saveAgent(root, { ...DEFAULT_AGENTS[0], slug: '../evil' })).rejects.toThrow();
  });
});

describe('the state of an agent', () => {
  it('is written into the agent file, shared with the team', async () => {
    await fresh();

    await setAgentState(root, 'claude', 'growth', AgentState.Hidden);

    expect(await readFile(join(root, '.feega', 'agents', 'growth.md'), 'utf8')).toContain('state: hidden\n');
    expect((await withTeam(root, 'claude')).find((agent) => agent.slug === 'growth')?.state).toBe(AgentState.Hidden);
  });

  it('writes nothing for Active again', async () => {
    await fresh();
    await setAgentState(root, 'claude', 'growth', AgentState.Off);

    await setAgentState(root, 'claude', 'growth', AgentState.Active);

    expect(await readFile(join(root, '.feega', 'agents', 'growth.md'), 'utf8')).not.toContain('state:');
  });

  it('does not invent an agent', async () => {
    await fresh();

    await setAgentState(root, 'claude', 'nobody', AgentState.Off);

    expect((await loadAgents(root)).map((agent) => agent.slug)).not.toContain('nobody');
  });
});
