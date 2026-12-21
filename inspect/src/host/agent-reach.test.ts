import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AgentState, Reach } from '../agents/agent-state';
import { saveAgent } from './agent-files';
import { reachRefusal } from './agent-reach';

const agent = { slug: 'growth', name: 'Growth', role: 'Grows', provider: 'claude', instructions: 'Grow.' };

describe('reaching an agent from its file', () => {
  it('allows an agent with no state and one that is Hidden', async () => {
    const root = await mkdtemp(join(tmpdir(), 'reach-'));
    await saveAgent(root, agent);
    await saveAgent(root, { ...agent, slug: 'quiet', name: 'Quiet', state: AgentState.Hidden });

    expect(await reachRefusal(root, 'growth', Reach.StartsAlone)).toBeNull();
    expect(await reachRefusal(root, 'quiet', Reach.StartsAlone)).toBeNull();
  });

  it('refuses an Off agent and says why', async () => {
    const root = await mkdtemp(join(tmpdir(), 'reach-'));
    await saveAgent(root, { ...agent, state: AgentState.Off });

    expect(await reachRefusal(root, 'growth', Reach.StartsAlone)).toBe('Growth is off and not available. Ask the user to turn it on.');
  });

  it('allows a slug that is not an agent file', async () => {
    const root = await mkdtemp(join(tmpdir(), 'reach-'));

    expect(await reachRefusal(root, 'data', Reach.StartsAlone)).toBeNull();
  });
});
