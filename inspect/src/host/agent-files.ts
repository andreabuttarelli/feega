import { readFile, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { writeAtomic } from './settings-safe/atomic-write';
import type { AgentState } from '../agents/agent-state';
import { LEAD, LEGACY_SEEDS, TEAMS, Team, newAgent, agentFromMarkdown, agentToMarkdown, type AgentDef } from '../agents/agent-def';

const DIR = join('.feega', 'agents');
const EXT = '.md';
const SLUG = /^[a-z0-9][a-z0-9-]*$/;

const fileOf = (root: string, slug: string): string => {
  if (!SLUG.test(slug)) {
    throw new Error(`Invalid agent name: ${slug}`);
  }

  return join(root, DIR, `${slug}${EXT}`);
};

export async function saveAgent(root: string, agent: AgentDef): Promise<void> {
  const file = fileOf(root, agent.slug);
  await writeAtomic(file, agentToMarkdown(agent));
}

export async function removeAgent(root: string, slug: string): Promise<void> {
  await rm(fileOf(root, slug), { force: true });
}

async function names(root: string): Promise<string[] | null> {
  try {
    return await readdir(join(root, DIR));
  } catch {
    return null;
  }
}

export async function loadAgents(root: string): Promise<AgentDef[]> {
  const found = await names(root);
  if (found === null) {
    return [];
  }
  const agents = await Promise.all(
    found
      .filter((name) => name.endsWith(EXT))
      .map(async (name) => agentFromMarkdown(name.slice(0, -EXT.length), await readFile(join(root, DIR, name), 'utf8'))));

  return agents.filter((agent): agent is AgentDef => agent !== null).sort((a, b) => a.name.localeCompare(b.name));
}

const TEAM_MARK = '.team';

const teamAdded = (root: string): Promise<boolean> => readFile(join(root, DIR, TEAM_MARK)).then(() => true, () => false);

const sameAs = (a: AgentDef, b: AgentDef): boolean => a.slug === b.slug && a.name === b.name && a.role === b.role && a.instructions === b.instructions;

const BLANK = newAgent([]);

const isLegacySeed = (agent: AgentDef): boolean => LEGACY_SEEDS.some((seed) => sameAs(agent, seed));

const isUntouchedSeed = (agent: AgentDef): boolean => isLegacySeed(agent) || sameAs({ ...agent, slug: BLANK.slug }, BLANK);

const PROVIDER_WHEN_NONE: Record<Team, string | null> = { [Team.Solo]: LEAD.provider, [Team.Classic]: null };

const teamOn = (team: Team, provider: string): AgentDef[] => TEAMS[team].map((agent) => ({ ...agent, provider }));

export async function withTeam(root: string, installed: string | null, team: Team = Team.Classic): Promise<AgentDef[]> {
  const provider = installed ?? PROVIDER_WHEN_NONE[team];
  const agents = (await loadAgents(root)).filter((agent) => !isLegacySeed(agent));
  if (provider === null || (await teamAdded(root))) {
    return agents;
  }

  const kept = agents.filter((agent) => !isUntouchedSeed(agent));
  const taken = new Set(kept.map((agent) => agent.slug));

  return [...kept, ...teamOn(team, provider).filter((agent) => !taken.has(agent.slug))].sort((a, b) => a.name.localeCompare(b.name));
}

export async function seedTeam(root: string, provider: string | null, team: Team = Team.Classic): Promise<AgentDef[]> {
  const loaded = await loadAgents(root);
  const stale = loaded.filter(isLegacySeed);
  await Promise.all(stale.map((agent) => rm(fileOf(root, agent.slug), { force: true })));

  const agents = loaded.filter((agent) => !isLegacySeed(agent));
  if (provider === null || (await teamAdded(root))) {
    return agents;
  }
  const seeds = agents.filter(isUntouchedSeed);
  await Promise.all(seeds.map((agent) => rm(fileOf(root, agent.slug), { force: true })));

  const taken = new Set(agents.map((agent) => agent.slug));
  const added = teamOn(team, provider).filter((agent) => !taken.has(agent.slug));
  await Promise.all(added.map((agent) => saveAgent(root, agent)));
  await writeAtomic(join(root, DIR, TEAM_MARK), '');

  return loadAgents(root);
}

export async function setAgentState(root: string, provider: string | null, slug: string, state: AgentState, team: Team = Team.Classic): Promise<void> {
  await seedTeam(root, provider, team);
  const agent = (await loadAgents(root)).find((each) => each.slug === slug);
  if (agent) {
    await saveAgent(root, { ...agent, state });
  }
}
