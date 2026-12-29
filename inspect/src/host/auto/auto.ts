import { ANY_EVENT, type Assignment } from '../events/app-event';
import { DEFAULT_LIMITS, TriggerKind, type Routine, type RoutineEvent } from '../routines/routine';
import { Outcome, type Run } from '../routines/store';

export const AUTO_TICK_MS = 30_000;

const WATCH_ID = 'watch';
const HOME = '/';
const WATCH_PROMPT = 'New activity arrived. Look at what it means for this project and prepare what would help. To read from a connected app use feega_app_tools with action find, then read. Send, post, comment, merge, publish, delete and buy nothing: draft it and ask in chat.';

type Job = { id: string; agent: string; routineId: string | null; wokeBy: string; content: string; tokenCap: number };

type Note = { agent: string; wokeBy: string; line: string };

export type AutoReply = { on: boolean; next?: Record<string, number>; jobs?: Job[]; notes?: Note[] };

export type AutoApi = { proactive: (body: Record<string, unknown>) => Promise<AutoReply>; lease: (mode: 'use') => Promise<unknown> };

export type AutoHands = {
  routines: () => Promise<Routine[]>;
  agents: () => Promise<{ id: string; role: string }[]>;
  run: (routine: Routine, event: RoutineEvent, runId: string) => Promise<Run | null>;
  tell: (agent: string, text: string) => Promise<unknown>;
  changed: () => unknown;
  muted: () => Promise<string[]>;
  timezone: () => Promise<string | null>;
};

export type Auto = { next: () => Record<string, number>; elsewhere: () => boolean; tick: () => Promise<void>; stop: () => void };

enum Result {
  Proposed = 'proposed',
  Nothing = 'nothing',
  Failed = 'failed'
}

const RESULT_OF: Partial<Record<Outcome, Result>> = { [Outcome.Proposed]: Result.Proposed, [Outcome.Nothing]: Result.Nothing };

const LINES: Record<Result, string> = {
  [Result.Proposed]: 'A proposal is ready for you to look at in Overview.',
  [Result.Nothing]: 'Nothing needed changing.',
  [Result.Failed]: 'It could not finish.'
};

function publishedOf(routines: Routine[]) {
  const enabled = routines.filter((one) => one.enabled);

  return {
    routines: enabled.flatMap(({ id, name, agent, trigger, limits }) => (trigger.kind === TriggerKind.Cron ? [{ id, name, agent, schedule: trigger.schedule, runsPerDay: limits.runsPerDay }] : [])),
    assignments: enabled.flatMap(({ id, agent, trigger }): Assignment[] => (trigger.kind === TriggerKind.App ? [{ app: trigger.app, event: trigger.event, agent, routine: id, config: trigger.config }] : []))
  };
}

const capped = (routine: Routine, job: Job): Routine => ({ ...routine, agent: job.agent, limits: { ...routine.limits, tokensPerDay: Math.min(routine.limits.tokensPerDay, job.tokenCap) } });

const watchRoutine = (job: Job): Routine => ({ id: WATCH_ID, name: `News from ${job.wokeBy}`, enabled: true, trigger: { kind: TriggerKind.App, app: WATCH_ID, event: ANY_EVENT, config: {}, filter: {} }, agent: job.agent, prompt: WATCH_PROMPT, scope: [HOME], limits: DEFAULT_LIMITS });

function eventOf(routine: Routine, job: Job, at: number): RoutineEvent {
  if (!job.content) {
    return { kind: TriggerKind.Cron, routineId: routine.id, at };
  }

  return { kind: TriggerKind.App, routineId: routine.id, app: job.wokeBy, event: routine.trigger.kind === TriggerKind.App ? routine.trigger.event : ANY_EVENT, payloads: [job.content], count: 1, at };
}

export function autoPilot(hands: AutoHands, api: AutoApi, now: () => number = Date.now): Auto {
  let state: Record<string, number> | null = null;
  let busy = false;

  const published = async () => ({ ...publishedOf(await hands.routines()), agents: await hands.agents() });

  function heard(reply: AutoReply): void {
    const next = reply.on ? (reply.next ?? {}) : null;
    const moved = JSON.stringify(next) !== JSON.stringify(state);
    state = next;
    moved && void hands.changed();
  }

  async function outcomeOf(job: Job): Promise<{ result: Result; tokens?: number } | null> {
    const routine = job.routineId ? (await hands.routines()).find((one) => one.id === job.routineId) : watchRoutine(job);
    if (!routine) {
      return { result: Result.Failed };
    }
    const run = await hands.run(capped(routine, job), eventOf(routine, job, now()), job.id);

    return run ? { result: RESULT_OF[run.outcome] ?? Result.Failed, tokens: run.tokens } : null;
  }

  async function work(job: Job): Promise<void> {
    await api.lease('use');
    const alive = setInterval(() => void api.lease('use').catch(() => undefined), AUTO_TICK_MS);
    try {
      const done = await outcomeOf(job).catch(() => ({ result: Result.Failed }));
      if (!done) {
        return;
      }
      await api.proactive({ act: 'report', id: job.id, ...done });
      await hands.tell(job.agent, `Woke up by itself for ${job.wokeBy}. ${LINES[done.result]}`);
    } finally {
      clearInterval(alive);
    }
  }

  async function sync(): Promise<void> {
    const timezone = await hands.timezone();
    const reply = await api.proactive({ act: 'sync', ...(await published()), muted: await hands.muted(), ...(timezone && { timezone }) });
    heard(reply);
    for (const note of reply.notes ?? []) {
      await hands.tell(note.agent, `Worth knowing, from ${note.wokeBy}: ${note.line}`);
    }
    for (const job of reply.jobs ?? []) {
      await work(job);
    }
  }

  async function tick(): Promise<void> {
    if (busy) {
      return;
    }
    busy = true;
    try {
      await sync();
    } finally {
      busy = false;
    }
  }

  const quietTick = () => void tick().catch(() => undefined);
  const timer = setInterval(quietTick, AUTO_TICK_MS);
  timer.unref?.();
  quietTick();

  return {
    next: () => state ?? {},
    elsewhere: () => state !== null,
    tick,
    stop: () => clearInterval(timer)
  };
}
