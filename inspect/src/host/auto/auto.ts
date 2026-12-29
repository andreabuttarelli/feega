import { ANY_EVENT, type Assignment } from '../events/app-event';
import { untrustedLines } from '../wake/wake-agent';
import { TriggerKind, type Routine, type RoutineEvent } from '../routines/routine';
import { Outcome, type Run } from '../routines/store';

export const AUTO_TICK_MS = 30_000;
export const NEWS_LIMIT_MS = 15 * 60_000;

const NOTHING_NEW = 'Nothing new.';
const NEWS_PROMPT = `New activity arrived while the person was away. Look at what it means for this project and prepare what would help. If it is a teammate's job, send it to them with a message. To read from a connected app use feega_app_tools with action find, then read. Send, post, comment, merge, publish, delete and buy nothing: draft it and ask here. If there is nothing to do, answer only: ${NOTHING_NEW}`;

type Job = { id: string; agent: string; routineId: string | null; wokeBy: string; from?: string; content: string; tokenCap: number };

type Note = { agent: string; wokeBy: string; line: string; ask?: string };

export type AutoReply = { on: boolean; next?: Record<string, number>; jobs?: Job[]; notes?: Note[] };

export type AutoApi = { proactive: (body: Record<string, unknown>) => Promise<AutoReply>; lease: (mode: 'use') => Promise<unknown> };

export type AutoHands = {
  routines: () => Promise<Routine[]>;
  agents: () => Promise<{ id: string; role: string }[]>;
  run: (routine: Routine, event: RoutineEvent, runId: string) => Promise<Run | null>;
  tell: (agent: string, text: string) => Promise<unknown>;
  news: (agent: string, from: string, text: string, runId: string) => Promise<{ reply: string } | { error: string }>;
  stop: (runId: string) => Promise<unknown>;
  changed: () => unknown;
  muted: () => Promise<string[]>;
  ask: (agent: string, text: string, brief: string) => Promise<unknown>;
  choices: () => Promise<Record<string, Record<string, string>>>;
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
    const routine = (await hands.routines()).find((one) => one.id === job.routineId);
    if (!routine) {
      return { result: Result.Failed };
    }
    const run = await hands.run(capped(routine, job), eventOf(routine, job, now()), job.id);

    return run ? { result: RESULT_OF[run.outcome] ?? Result.Failed, tokens: run.tokens } : null;
  }

  async function delivered(job: Job): Promise<{ result: Result }> {
    let limit: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<{ error: string }>((resolve) => {
      limit = setTimeout(() => void hands.stop(job.id).finally(() => resolve({ error: 'too_long' })), NEWS_LIMIT_MS);
    });
    const outcome = await Promise.race([hands.news(job.agent, job.from ?? job.wokeBy, [NEWS_PROMPT, ...untrustedLines(job.content)].join('\n\n'), job.id), late]).finally(() => clearTimeout(limit));
    if ('error' in outcome) {
      return { result: Result.Failed };
    }

    return { result: outcome.reply.trim().startsWith(NOTHING_NEW) ? Result.Nothing : Result.Proposed };
  }

  async function work(job: Job): Promise<void> {
    await api.lease('use');
    const alive = setInterval(() => void api.lease('use').catch(() => undefined), AUTO_TICK_MS);
    try {
      const done = await (job.routineId ? outcomeOf(job) : delivered(job)).catch(() => ({ result: Result.Failed }));
      if (!done) {
        return;
      }
      await api.proactive({ act: 'report', id: job.id, ...done });
      if (job.routineId) {
        await hands.tell(job.agent, `Woke up by itself for ${job.from ?? job.wokeBy}. ${LINES[done.result]}`);
      }
    } finally {
      clearInterval(alive);
    }
  }

  async function sync(): Promise<void> {
    const timezone = await hands.timezone();
    const reply = await api.proactive({ act: 'sync', ...(await published()), muted: await hands.muted(), choices: await hands.choices(), ...(timezone && { timezone }) });
    heard(reply);
    for (const note of reply.notes ?? []) {
      await (note.ask ? hands.ask(note.agent, note.line, note.ask) : hands.tell(note.agent, `Worth knowing, from ${note.wokeBy}: ${note.line}`));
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
