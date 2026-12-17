import type { AgentPoint } from '../agents/agent-point';

export type Spot = AgentPoint & { at: number };

export const IDLE_MS = 8000;

const GONE_MS = 10_000;
const CLOCK_MS = 1000;

export function agentSpots(now: () => number) {
  let list = $state.raw<Spot[]>([]);
  let clock = $state(now());
  let timer: ReturnType<typeof setInterval> | null = null;

  const sweep = () => {
    clock = now();
    const alive = list.filter((spot) => clock - spot.at < GONE_MS);
    if (alive.length !== list.length) {
      list = alive;
    }
    if (alive.length === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };

  return {
    get list() {
      return list;
    },
    get clock() {
      return clock;
    },
    heard(point: AgentPoint) {
      const key = point.agent.toLowerCase();
      list = [...list.filter((spot) => spot.agent.toLowerCase() !== key), { ...point, at: now() }];
      clock = now();
      timer ??= setInterval(sweep, CLOCK_MS);
    }
  };
}

export const spots = agentSpots(() => Date.now());
