import { isQuiet, nextDue } from './clock';
import { Verdict, decide, type Ask } from './decide';
import { DAY_MS, MILLI, RULES, Wake, monthStart, runCredits } from './rules';
import { Result, RunKind, RunState, type HeldEvent, type Limits, type NewRun, type ProactiveStore, type Project, type Run } from './store';

export enum Started {
  Started = 'started',
  Busy = 'busy',
  Refused = 'refused'
}

export type Facts = { head: string | null; news: string[] };

export type TickDeps = {
  store: ProactiveStore;
  now: () => number;
  mayRun: (project: Project) => Promise<Wake>;
  facts: (project: Project) => Promise<Facts | null>;
  ask: (project: Project) => Ask;
  start: (project: Project) => Promise<Started>;
  notify: (project: Project, run: Run) => Promise<void>;
  machineSpent: (machineId: string) => Promise<{ minutes: number; millicreditsPerMinute: number; stopped: boolean }>;
};

const CHECK_WOKE = 'a periodic check';
const CEILING_WOKE = 'this month';
const CEILING_LINE = 'Working by itself reached this month\'s limit of credits. It starts again on the 1st. Nothing more is charged.';
const UNPAID_LINE = 'Nothing ran by itself: in Cloud it uses Feega credits, from the credits plan.';

export const limitsOf = (runsPerDay: number, now = Date.now()): Limits => ({
  since: now - DAY_MS,
  projectRuns: runsPerDay,
  teamRuns: RULES.runsPerTeamDay,
  projectMinutes: RULES.minutesPerProjectDay,
  teamMinutes: RULES.minutesPerTeamDay,
  runMinutes: RULES.minutesPerRun,
  projectTokens: RULES.tokensPerProjectDay,
  teamTokens: RULES.tokensPerTeamDay,
  runTokens: RULES.tokensPerRun,
  ...creditLimitsOf(now)
});

const creditLimitsOf = (now: number) => ({ month: monthStart(now), projectCredits: RULES.creditsPerProjectMonth * MILLI, teamCredits: RULES.creditsPerTeamMonth * MILLI, runCredits: runCredits * MILLI, lookCredits: RULES.lookCredits * MILLI });

const emptyStreak = (runs: Run[], key: string): boolean => {
  const last = runs.filter((one) => one.wokeBy === key && one.finishedAt !== null && one.kind === RunKind.Work).slice(-RULES.emptyInARow);

  return last.length === RULES.emptyInARow && last.every((one) => one.result !== Result.Proposed);
};

async function addRun(deps: TickDeps, project: Project, run: Pick<NewRun, 'key' | 'agent' | 'wokeBy' | 'content' | 'line'> & Partial<NewRun>): Promise<void> {
  const kind = run.kind ?? RunKind.Work;
  const made = await deps.store.addRun({ projectId: project.projectId, orgId: project.orgId, routineId: null, kind, state: kind === RunKind.Tell ? RunState.Done : RunState.Waiting, createdAt: deps.now(), ...run });
  if (made && made.kind === RunKind.Tell) {
    await deps.notify(project, made);
  }
}

async function keepClock(deps: TickDeps, ticked: Project): Promise<void> {
  const latest = (await deps.store.project(ticked.projectId)) ?? ticked;
  const nextOf = (id: string, schedule: string) => ticked.routines.find((one) => one.id === id && one.schedule === schedule)?.nextAt;

  await deps.store.save({ ...latest, lookedAt: ticked.lookedAt, head: ticked.head, startedAt: ticked.startedAt, routines: latest.routines.map((one) => ({ ...one, nextAt: nextOf(one.id, one.schedule) ?? one.nextAt })) });
}

async function dueRoutines(deps: TickDeps, project: Project): Promise<Project> {
  const now = deps.now();
  const routines = [];

  for (const routine of project.routines) {
    if (routine.nextAt !== null && routine.nextAt <= now) {
      await addRun(deps, project, { key: `routine:${routine.id}:${routine.nextAt}`, agent: routine.agent, wokeBy: routine.name, routineId: routine.id, content: '', line: '' });
    }
    routines.push({ ...routine, nextAt: routine.nextAt !== null && routine.nextAt > now ? routine.nextAt : nextDue(routine.schedule, project.timezone, now) });
  }

  return { ...project, routines };
}

const newsOf = (events: HeldEvent[]): string => events.map((one) => `${one.app} ${one.event}\n${one.content}`).join('\n\n');

async function judge(deps: TickDeps, project: Project, look: { news: string; wokeBy: string; key: string; slot: string; events?: HeldEvent[] }): Promise<boolean> {
  const now = deps.now();
  const limits = { since: now - DAY_MS, project: RULES.looksPerProjectDay, team: RULES.looksPerTeamDay, ...creditLimitsOf(now) };
  if (!(await deps.store.claimLook(project.orgId, project.projectId, now, look.slot, limits))) {
    return false;
  }
  const choice = await decide(deps.ask(project), project.agents, look.news);
  if (!choice) {
    return false;
  }
  if (choice.verdict === Verdict.Nothing) {
    return true;
  }
  const main = project.agents[0]?.id;
  const events = look.events ? await ownEvents(deps, project, look.events) : null;
  if (!main || events?.length === 0) {
    return true;
  }
  const kind = choice.verdict === Verdict.Tell ? RunKind.Tell : RunKind.Work;
  await addRun(deps, project, { key: look.key, kind, agent: main, wokeBy: look.wokeBy, content: events ? newsOf(events) : look.news, line: choice.line });

  return true;
}

async function ownEvents(deps: TickDeps, project: Project, events: HeldEvent[]): Promise<HeldEvent[]> {
  const owned = [];
  for (const event of events) {
    if (await deps.store.claimEvent(project.orgId, event.key, project.projectId)) {
      owned.push(event);
    }
  }

  return owned;
}

async function arrivedEvents(deps: TickDeps, project: Project): Promise<void> {
  const now = deps.now();
  const waiting = (await deps.store.events(project.projectId)).filter((one) => !project.settings.muted.includes(one.app)).sort((a, b) => a.at - b.at);
  if (!waiting.length || now - waiting[0].at < RULES.bundleMs || isQuiet(now, project.timezone)) {
    return;
  }

  const bundle = waiting.slice(0, RULES.eventsPerLook);
  const slot = `event:${bundle[0].key}:${Math.floor(now / RULES.bundleMs)}`;
  const judged = await judge(deps, project, { news: newsOf(bundle), wokeBy: [...new Set(bundle.map((one) => one.app))].join(', '), key: `event:${bundle[0].key}`, slot, events: bundle });
  if (judged) {
    await deps.store.dropEvents(project.projectId, bundle.map((one) => one.key));
  }
}

async function silentCheck(deps: TickDeps, project: Project): Promise<void> {
  const apps = (project.silent ?? []).filter((app) => !project.settings.muted.includes(app));
  const agent = project.agents[0]?.id;
  if (!apps.length || !agent) {
    return;
  }
  const names = apps.join(', ');
  await addRun(deps, project, { key: `apps:${Math.floor(deps.now() / RULES.silentAppsEveryMs)}`, agent, wokeBy: names, content: `These connected apps send no events. Look at what is new in them with their read tools: ${names}`, line: '' });
}

async function periodicCheck(deps: TickDeps, project: Project): Promise<Project> {
  const now = deps.now();
  if (now - project.lookedAt < RULES.checkEveryMs || isQuiet(now, project.timezone)) {
    return project;
  }
  await silentCheck(deps, project);
  const facts = await deps.facts(project);
  if (!facts) {
    return project;
  }
  const slot = `check:${Math.floor(now / RULES.checkEveryMs)}`;
  if (facts.news.length && !(await judge(deps, project, { news: facts.news.join('\n'), wokeBy: CHECK_WOKE, key: slot, slot }))) {
    return project;
  }

  return { ...project, lookedAt: now, head: facts.head ?? project.head };
}

async function settleStale(deps: TickDeps, open: Run[]): Promise<void> {
  const now = deps.now();
  const working = open.some((one) => one.state === RunState.Running);
  for (const run of open) {
    const lost = (run.state === RunState.Starting && !working && now - run.movedAt > RULES.claimWithinMs) || (run.state === RunState.Running && now - run.movedAt > RULES.runsWithinMs);
    if (lost) {
      const attempts = run.attempts + 1;
      await deps.store.move(run.id, run.state, { state: attempts >= RULES.attempts ? RunState.Failed : RunState.Waiting, attempts, movedAt: now, inChat: attempts >= RULES.attempts });
    }
    if (run.state === RunState.Waiting && now - run.createdAt > RULES.keptMs) {
      await deps.store.move(run.id, RunState.Waiting, { state: RunState.Expired, content: '', movedAt: now, inChat: true });
    }
  }
}

async function minutesOf(deps: TickDeps, run: Run): Promise<{ minutes: number; rate: number; final: boolean }> {
  if (!run.machineId || run.startedAt === null) {
    return { minutes: 0, rate: 0, final: true };
  }
  const machine = await deps.machineSpent(run.machineId);
  const later = (await deps.store.runsSince(run.orgId, run.startedAt - RULES.keptMs)).filter((one) => one.machineId === run.machineId && (one.startedAt ?? 0) > run.startedAt!).map((one) => one.machineFrom);
  const until = later.length ? Math.min(...later) : machine.minutes;

  return { minutes: Math.max(0, until - run.machineFrom), rate: machine.millicreditsPerMinute, final: machine.stopped || later.length > 0 };
}

async function settleCharges(deps: TickDeps, projectId: string): Promise<void> {
  for (const run of await deps.store.unsettled(projectId)) {
    const { minutes, rate, final } = await minutesOf(deps, run);
    const real = run.aiSpent + minutes * rate;
    await deps.store.move(run.id, run.state, { charged: final ? real : Math.max(runCredits * MILLI, real), settled: final });
  }
}

async function noteCeiling(deps: TickDeps, project: Project): Promise<void> {
  const limits = creditLimitsOf(deps.now());
  const spent = await deps.store.spent(project.orgId, project.projectId, limits.month, limits.runCredits, limits.lookCredits);
  const full = spent.project + limits.runCredits > limits.projectCredits || spent.team + limits.runCredits > limits.teamCredits;
  if (!full) {
    return;
  }
  await addRun(deps, project, { key: `ceiling:${limits.month}`, kind: RunKind.Tell, agent: project.agents[0]?.id ?? '', wokeBy: CEILING_WOKE, content: '', line: CEILING_LINE });
}

async function noteUnpaid(deps: TickDeps, project: Project): Promise<void> {
  const now = deps.now();
  const due = project.routines.some((one) => one.nextAt !== null && one.nextAt <= now) || (await deps.store.events(project.projectId)).length > 0;
  if (!due) {
    return;
  }
  await addRun(deps, project, { key: `unpaid:${monthStart(now)}`, kind: RunKind.Tell, agent: project.agents[0]?.id ?? '', wokeBy: CEILING_WOKE, content: '', line: UNPAID_LINE });
}

async function startWork(deps: TickDeps, project: Project): Promise<void> {
  const now = deps.now();
  await settleStale(deps, await deps.store.open(project.projectId));

  const open = await deps.store.open(project.projectId);
  const waiting = open.filter((one) => one.state === RunState.Waiting);
  if (!waiting.length || open.some((one) => one.state === RunState.Starting || one.state === RunState.Running) || now - project.startedAt < RULES.startGapMs) {
    return;
  }

  const history = await deps.store.runsSince(project.orgId, now - RULES.keptMs);
  const limits = limitsOf(project.settings.runsPerDay, now);
  const recent = history.filter((each) => each.projectId === project.projectId && each.createdAt >= limits.since);
  const claimed = [];
  for (const run of waiting.filter((one) => !emptyStreak(recent, one.wokeBy))) {
    if (await deps.store.claimRun(run, now, limits)) {
      claimed.push(run);
    }
  }
  if (!claimed.length) {
    await noteCeiling(deps, project);

    return;
  }

  const outcome = await deps.start(project).catch(() => Started.Refused);
  if (outcome === Started.Started) {
    await keepClock(deps, { ...project, startedAt: now });

    return;
  }
  for (const run of claimed) {
    await deps.store.move(run.id, RunState.Starting, { state: RunState.Waiting, movedAt: now });
  }
}

async function tickProject(deps: TickDeps, found: Project): Promise<void> {
  const wake = await deps.mayRun(found);
  if (wake === Wake.Unpaid) {
    await noteUnpaid(deps, found);
  }
  if (wake !== Wake.Yes) {
    return;
  }

  let project = await dueRoutines(deps, found);
  await arrivedEvents(deps, project);
  project = await periodicCheck(deps, project);
  await keepClock(deps, project);
  await settleCharges(deps, project.projectId);
  await startWork(deps, project);
}

async function leased(deps: TickDeps, projectId: string): Promise<void> {
  const now = deps.now();
  if (!(await deps.store.lease(projectId, now, now + RULES.leaseMs))) {
    return;
  }
  try {
    const project = await deps.store.project(projectId);
    if (project) {
      await tickProject(deps, project);
    }
  } finally {
    await deps.store.release(projectId);
  }
}

export async function tickProactive(deps: TickDeps): Promise<{ projects: number; failed: number }> {
  const projects = await deps.store.projects();
  let failed = 0;

  for (const { projectId } of projects) {
    await leased(deps, projectId).catch((error) => {
      failed += 1;
      console.error('[proactive]', projectId, error);
    });
  }

  return { projects: projects.length, failed };
}
