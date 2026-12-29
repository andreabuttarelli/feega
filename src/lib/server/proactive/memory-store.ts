import { RunState, type HeldEvent, type Limits, type ProactiveStore, type Project, type Run, type AppRead } from './store';

const MINUTE_MS = 60_000;
const WAKE_MINUTES = 5;

const OPEN: ReadonlySet<RunState> = new Set([RunState.Waiting, RunState.Starting, RunState.Running]);

const HELD: ReadonlySet<RunState> = new Set([RunState.Starting, RunState.Running]);

const minutesOf = (run: Run, full: number): number => (run.finishedAt === null || run.startedAt === null ? full : Math.min(full, Math.ceil((run.finishedAt - run.startedAt) / MINUTE_MS) + WAKE_MINUTES));

const tokensOf = (run: Run, full: number): number => (run.finishedAt === null || run.tokens === null ? full : run.tokens);

function fits(team: Run[], project: Run[], limits: Limits): boolean {
  const room = (runs: Run[], count: number, minutes: number, tokens: number): boolean =>
    runs.length < count && runs.reduce((sum, one) => sum + minutesOf(one, limits.runMinutes), 0) + limits.runMinutes <= minutes && runs.reduce((sum, one) => sum + tokensOf(one, limits.runTokens), 0) + limits.runTokens <= tokens;

  return room(team, limits.teamRuns, limits.teamMinutes, limits.teamTokens) && room(project, limits.projectRuns, limits.projectMinutes, limits.projectTokens);
}

const countedOf = (run: Run, reserve: number): number => run.charged ?? Math.max(reserve, run.aiSpent);

export function memoryStore(): ProactiveStore {
  const projects = new Map<string, Project>();
  const events = new Map<string, HeldEvent>();
  const runs: Run[] = [];
  const looks: { orgId: string; projectId: string; at: number; slot: string }[] = [];
  const leases = new Map<string, number>();
  const claimed = new Set<string>();
  const logged: AppRead[] = [];
  const holds = new Map<string, { runId: string; millicredits: number }>();
  const monthOf = (orgId: string, projectId: string, month: number, reserve: number, look: number) => {
    const counted = runs.filter((one) => one.orgId === orgId && (HELD.has(one.state) || (one.startedAt !== null && one.startedAt >= month)));
    const seen = looks.filter((one) => one.orgId === orgId && one.at >= month);
    const sum = (mine: Run[], many: number) => mine.reduce((total, one) => total + countedOf(one, reserve), many * look);

    return { project: sum(counted.filter((one) => one.projectId === projectId), seen.filter((one) => one.projectId === projectId).length), team: sum(counted, seen.length) };
  };
  const held = (runId: string): number => [...holds.values()].filter((one) => one.runId === runId).reduce((sum, one) => sum + one.millicredits, 0);
  const copy = <T>(value: T): T => structuredClone(value);

  return {
    projects: async () => copy([...projects.values()]),
    project: async (id) => copy(projects.get(id) ?? null),
    save: async (project) => void projects.set(project.projectId, copy(project)),
    addEvent: async (_orgId, event) => void events.set(`${event.projectId} ${event.key}`, event),
    events: async (projectId) => copy([...events.values()].filter((one) => one.projectId === projectId)),
    dropEvents: async (projectId, keys) => keys.forEach((key) => events.delete(`${projectId} ${key}`)),
    logRead: async (read) => void logged.push({ ...read }),
    reads: async (runId) => logged.filter((one) => one.runId === runId),

    addRun: async (run) => {
      if (runs.some((one) => one.projectId === run.projectId && one.key === run.key)) {
        return null;
      }
      const made: Run = { ...run, id: `run${runs.length + 1}`, result: null, attempts: 0, movedAt: run.createdAt, startedAt: null, finishedAt: null, tokens: null, inChat: false, aiSpent: 0, charged: null, machineId: null, machineFrom: 0, settled: false };
      runs.push(made);

      return copy(made);
    },
    run: async (id) => copy(runs.find((one) => one.id === id) ?? null),
    runsSince: async (orgId, since) => copy(runs.filter((one) => one.orgId === orgId && one.createdAt >= since)),
    open: async (projectId) => copy(runs.filter((one) => one.projectId === projectId && (OPEN.has(one.state) || !one.inChat))),
    move: async (id, from, patch) => {
      const run = runs.find((one) => one.id === id);
      if (!run || run.state !== from) {
        return false;
      }
      Object.assign(run, patch);

      return true;
    },
    async claimRun(run, now, limits) {
      const found = runs.find((one) => one.id === run.id);
      const elsewhere = runs.some((one) => one.projectId === run.projectId && HELD.has(one.state) && one.movedAt !== now);
      if (!found || found.state !== RunState.Waiting || elsewhere) {
        return false;
      }
      const counted = runs.filter((one) => one.orgId === run.orgId && (HELD.has(one.state) || (one.startedAt !== null && one.startedAt >= limits.since)));
      const spent = monthOf(run.orgId, run.projectId, limits.month, limits.runCredits, limits.lookCredits);
      if (spent.project + limits.runCredits > limits.projectCredits || spent.team + limits.runCredits > limits.teamCredits) {
        return false;
      }
      if (!fits(counted, counted.filter((one) => one.projectId === run.projectId), limits)) {
        return false;
      }
      Object.assign(found, { state: RunState.Starting, movedAt: now });

      return true;
    },
    async claimLook(orgId, projectId, at, slot, limits) {
      const recent = looks.filter((one) => one.orgId === orgId && one.at >= limits.since);
      const full = recent.length >= limits.team || recent.filter((one) => one.projectId === projectId).length >= limits.project;
      const spent = monthOf(orgId, projectId, limits.month, limits.runCredits, limits.lookCredits);
      if (spent.project + limits.lookCredits > limits.projectCredits || spent.team + limits.lookCredits > limits.teamCredits) {
        return false;
      }
      if (full || looks.some((one) => one.projectId === projectId && one.slot === slot)) {
        return false;
      }
      looks.push({ orgId, projectId, at, slot });

      return true;
    },
    async lease(projectId, now, until) {
      if ((leases.get(projectId) ?? 0) > now) {
        return false;
      }
      leases.set(projectId, until);

      return true;
    },
    release: async (projectId) => void leases.delete(projectId),
    async claimEvent(orgId, key) {
      const free = !claimed.has(`${orgId} ${key}`);
      claimed.add(`${orgId} ${key}`);

      return free;
    },
    spent: async (orgId, projectId, month, reserve, look) => monthOf(orgId, projectId, month, reserve, look),
    unsettled: async (projectId) => copy(runs.filter((one) => one.projectId === projectId && !one.settled && one.startedAt !== null && !OPEN.has(one.state))),
    async holdAi(runId, requestId, millicredits, cap) {
      if (held(runId) + millicredits > cap) {
        return false;
      }
      holds.set(requestId, { runId, millicredits });

      return true;
    },
    async settleAi(requestId, millicredits) {
      const hold = holds.get(requestId);
      const run = runs.find((one) => one.id === hold?.runId);
      if (!hold || !run) {
        return;
      }
      holds.set(requestId, { ...hold, millicredits });
      run.aiSpent = held(run.id);
    }
  };
}
