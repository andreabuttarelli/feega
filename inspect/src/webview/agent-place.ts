import { shownDefName } from './chat-face';
import type { AgentDef } from '../agents/agent-def';
import type { Spot } from './agent-spots.svelte';
import type { Point } from './swarm-engine';

export type OnElement = { selector: string; lane: number; card: string };

export type AgentCursorView = { id: string; name: string; seed: string; provider: string; color: string; label: string; at: number; point: Point; on?: OnElement };

export type Who = { seed: string; name: string; provider: string };

const LANE_PX = 34;
const NEAR_PX = 24;
const DEFAULT_PROVIDER = 'claude';

export function whoIs(agent: string, defs: AgentDef[]): Who {
  const key = agent.toLowerCase();
  const def = defs.find((each) => each.slug.toLowerCase() === key || each.name.toLowerCase() === key);

  return def ? { seed: def.slug, name: shownDefName(def), provider: def.provider } : { seed: agent, name: agent === 'Feego' || agent === 'Designer' ? 'Agent' : agent, provider: DEFAULT_PROVIDER };
}

export async function placeSpots(spots: Spot[], where: (spot: Spot) => Promise<(Point & { selector?: string; card?: string }) | null>, who: (agent: string) => Who, colorOf: (seed: string) => string): Promise<AgentCursorView[]> {
  const found = await Promise.all(spots.map(async (spot) => ({ spot, point: await where(spot) })));
  const placed: AgentCursorView[] = [];

  for (const { spot, point } of found) {
    if (!point) {
      continue;
    }
    let y = point.y;
    while (placed.some((other) => Math.abs(other.point.x - point.x) < NEAR_PX && Math.abs(other.point.y - y) < LANE_PX)) {
      y += LANE_PX;
    }
    const { seed, name, provider } = who(spot.agent);
    placed.push({ id: spot.agent.toLowerCase(), name, seed, provider, color: colorOf(seed), label: spot.label ?? '', at: spot.at, point: { x: point.x, y }, on: point.selector ? { selector: point.selector, lane: y - point.y, card: point.card ?? '' } : undefined });
  }

  return placed;
}
