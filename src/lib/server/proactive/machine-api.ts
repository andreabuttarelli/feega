import { namedOf, type AppName } from './notice';
import { json } from '@sveltejs/kit';
import type { Assignment } from '../../../../inspect/src/host/events/app-event';
import { Caller, machineCallerOf, type MachineAuth } from '../cloud-sandbox/machine-auth';
import { nextDue, zoneOf } from './clock';
import { RULES, billedMinutesPerRun } from './rules';
import type { Choices, Following, Need } from './watches';
import { Result, RunKind, RunState, type Agent, type Project, type ProactiveStore, type Run, type Scheduled, type Settings, type Watch } from './store';

enum Http {
  BadRequest = 400,
  Unauthorized = 401,
  Forbidden = 403,
  Gone = 410
}

export type Home = { orgId: string; projectId: string; name: string; repo: string | null };

export type MachinePorts = {
  auth: MachineAuth;
  on: boolean;
  store: ProactiveStore;
  now: () => number;
  home: (sandboxId: string) => Promise<Home | null>;
  canEdit: (orgId: string, userId: string) => Promise<boolean>;
  maySpend: (orgId: string, userId: string) => Promise<boolean>;
  appName: AppName;
  connected: (orgId: string) => Promise<string[]>;
  watches: (orgId: string, apps: string[], repo: string | null, assignments: Assignment[], choices: Choices) => Promise<Following>;
  subscribe: (orgId: string) => Promise<void>;
  notify: (project: Project, run: Run) => Promise<void>;
  machineSpent: (machineId: string) => Promise<{ minutes: number }>;
};

const NAME_CHARS = 80;
const MAX_LISTED = 50;
const ID = /^[a-z0-9][a-z0-9_-]{0,63}$/i;

export const DEFAULT_SETTINGS: Settings = { muted: [], runsPerDay: RULES.runsPerProjectDay };

const listOf = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.slice(0, MAX_LISTED).filter((one) => one && typeof one === 'object') : []);

const isId = (value: unknown): value is string => typeof value === 'string' && ID.test(value);

const short = (value: unknown): string => (typeof value === 'string' ? value.slice(0, NAME_CHARS) : '');

function scheduledOf(value: unknown, project: Project, now: number): Scheduled[] {
  return listOf(value).flatMap((one) => {
    if (!isId(one.id) || !isId(one.agent) || typeof one.schedule !== 'string') {
      return [];
    }
    const kept = project.routines.find((each) => each.id === one.id && each.schedule === one.schedule);
    const nextAt = kept?.nextAt ?? nextDue(one.schedule, project.timezone, now);
    const runsPerDay = Number.isInteger(one.runsPerDay) ? (one.runsPerDay as number) : RULES.runsPerProjectDay;

    return nextAt === null ? [] : [{ id: one.id, name: short(one.name), agent: one.agent, schedule: one.schedule.slice(0, NAME_CHARS), runsPerDay, nextAt }];
  });
}

const assignmentsOf = (value: unknown): Assignment[] =>
  listOf(value).flatMap((one) => (isId(one.app) && isId(one.event) && isId(one.agent) && isId(one.routine) ? [{ app: one.app, event: one.event, agent: one.agent, routine: one.routine, config: one.config && typeof one.config === 'object' ? (one.config as Record<string, unknown>) : {} }] : []));

const agentsOf = (value: unknown): Agent[] => listOf(value).flatMap((one) => (isId(one.id) ? [{ id: one.id, role: short(one.role) }] : []));

const namesOf = (value: unknown, kept: string[]): string[] => (Array.isArray(value) ? value.filter(isId).slice(0, MAX_LISTED) : kept);

const CHOICE_CHARS = 200;

function choicesOf(value: unknown, kept: Choices = {}): Choices {
  if (!value || typeof value !== 'object') {
    return kept;
  }

  return Object.fromEntries(
    Object.entries(value)
      .filter(([app, fields]) => isId(app) && fields && typeof fields === 'object')
      .slice(0, MAX_LISTED)
      .map(([app, fields]) => [app, Object.fromEntries(Object.entries(fields as object).flatMap(([field, given]) => (isId(field) && typeof given === 'string' ? [[field, given.slice(0, CHOICE_CHARS)]] : [])))])
  );
}

const fresh = (home: Home, orgId: string, userId: string, now: number): Project => ({ projectId: home.projectId, orgId, userId, name: home.name, repo: home.repo, timezone: 'UTC', settings: DEFAULT_SETTINGS, routines: [], assignments: [], followed: [], told: [], agents: [], watches: [], lookedAt: now, startedAt: 0, head: null });

type Caller_ = { orgId: string; userId: string; machineId: string; home: Home };

const nextTimes = (project: Project): Record<string, number> => Object.fromEntries(project.routines.flatMap((one) => (one.nextAt === null ? [] : [[one.id, one.nextAt]])));

async function sync(ports: MachinePorts, caller: Caller_, body: Record<string, unknown>): Promise<Response> {
  const now = ports.now();
  const connected = await ports.connected(caller.orgId);
  const kept = await ports.store.project(caller.home.projectId);
  const spender = await ports.maySpend(caller.orgId, caller.userId);
  if (!kept && !spender) {
    return json({ on: true, next: {}, jobs: [], notes: [] });
  }

  const base = kept ?? fresh(caller.home, caller.orgId, caller.userId, now);
  const timezone = typeof body.timezone === 'string' ? zoneOf(body.timezone) : base.timezone;
  const zoned: Project = { ...base, timezone, repo: caller.home.repo, name: caller.home.name, routines: timezone !== base.timezone ? [] : base.routines };
  const settings: Settings = { ...zoned.settings, muted: namesOf(body.muted, zoned.settings.muted) };
  const assignments = assignmentsOf(body.assignments);
  const followed = connected.filter((app) => !settings.muted.includes(app));
  const choices = choicesOf(body.choices, zoned.choices);
  const moved = JSON.stringify([followed, assignments, choices]) !== JSON.stringify([base.followed, base.assignments, base.choices ?? {}]);
  const following = moved ? await ports.watches(caller.orgId, followed, caller.home.repo, assignments.filter((one) => followed.includes(one.app)), choices) : null;
  const project: Project = {
    ...zoned,
    settings,
    assignments,
    followed,
    ...(spender && { userId: caller.userId }),
    routines: scheduledOf(body.routines, zoned, now),
    agents: agentsOf(body.agents),
    choices,
    ...following
  };
  await ports.store.save(project);
  if (JSON.stringify(project.watches) !== JSON.stringify(base.watches)) {
    await ports.subscribe(caller.orgId).catch((error) => console.error('[proactive] subscribe', error));
  }

  return json({ on: true, next: nextTimes(project), ...(await handOver(ports, project, caller.machineId)) });
}

async function startOf(ports: MachinePorts, project: Project, machineId: string): Promise<number> {
  const { minutes } = await ports.machineSpent(machineId);
  const used = (await ports.store.runsSince(project.orgId, ports.now() - RULES.keptMs)).some((one) => one.machineId === machineId);

  return used || minutes > billedMinutesPerRun ? minutes : 0;
}

const askedKey = (app: string): string => `ask:${app}`;

const askBrief = ({ app, fields }: Need): string => `You asked the person for ${fields.join(', ')} so the news of ${app} can be followed. When they answer, find the exact values with feega_app_tools if needed, then call feega_app_follow with app "${app}", follow true and choices.`;

async function handOver(ports: MachinePorts, project: Project, machineId: string) {
  const jobs = [];
  const notes = [];
  const spending = await ports.maySpend(project.orgId, project.userId);

  for (const run of await ports.store.open(project.projectId)) {
    const now = ports.now();
    const runnable = spending && run.state === RunState.Starting;
    if (runnable && !jobs.length && (await ports.store.move(run.id, run.state, { state: RunState.Running, movedAt: now, startedAt: now, machineId, machineFrom: await startOf(ports, project, machineId), charged: null, settled: false }))) {
      jobs.push({ id: run.id, agent: run.agent, routineId: run.routineId, wokeBy: run.wokeBy, from: await namedOf(ports.appName, run.wokeBy, project.followed), content: run.content, tokenCap: RULES.tokensPerRun });
    }
    if (run.kind === RunKind.Tell && !run.inChat && (await ports.store.move(run.id, run.state, { inChat: true, content: '' }))) {
      notes.push({ agent: run.agent, wokeBy: await namedOf(ports.appName, run.wokeBy, project.followed), line: run.line });
    }
  }

  const questions = (project.needs ?? []).filter((need) => !project.told.includes(askedKey(need.app)));
  for (const need of project.agents[0] ? questions : []) {
    const app = await ports.appName(need.app);
    notes.push({ agent: project.agents[0].id, wokeBy: app, line: `Which ${app} ${(need.labels ?? need.fields).join(' and ')} should I follow?`, ask: askBrief(need) });
  }

  const waiting = (project.needs ?? []).map((need) => need.app);
  const unsaid = project.followed.filter((app) => !project.told.includes(app) && !waiting.includes(app));
  if (unsaid.length && project.agents[0]) {
    notes.push({ agent: project.agents[0].id, wokeBy: await namedOf(ports.appName, unsaid.join(', '), unsaid), line: 'I now follow what is new there. Ask me to stop for this project, or disconnect the app.' });
  }
  if (project.agents[0] && (unsaid.length || questions.length)) {
    await ports.store.save({ ...project, told: [...project.told, ...unsaid, ...questions.map((need) => askedKey(need.app))] });
  }

  return { jobs, notes };
}

async function report(ports: MachinePorts, caller: Caller_, body: Record<string, unknown>): Promise<Response> {
  const run = typeof body.id === 'string' ? await ports.store.run(body.id) : null;
  const project = await ports.store.project(caller.home.projectId);
  const result = Object.values(Result).find((one) => one === body.result);
  if (!run || !project || run.projectId !== project.projectId || !result) {
    return json({ error: 'invalid_report' }, { status: Http.BadRequest });
  }

  const state = result === Result.Failed ? RunState.Failed : RunState.Done;
  const now = ports.now();
  const tokens = Number.isInteger(body.tokens) && (body.tokens as number) >= 0 ? (body.tokens as number) : null;
  const finished = await ports.store.move(run.id, RunState.Running, { state, result, tokens, finishedAt: now, movedAt: now, inChat: true, content: '' });
  if (finished && result === Result.Proposed) {
    await ports.notify(project, run);
  }

  return json({ ok: finished });
}

const ACTS: Record<string, (ports: MachinePorts, caller: Caller_, body: Record<string, unknown>) => Promise<Response>> = { sync, report };

export async function proactiveHandler(request: Request, ports: MachinePorts): Promise<Response> {
  const caller = await machineCallerOf(request, ports.auth);
  if (caller.kind !== Caller.Machine) {
    return json({ error: 'invalid_token' }, { status: Http.Unauthorized });
  }
  if (!ports.on) {
    return json({ on: false });
  }

  const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const act = ACTS[String(body.act)];
  const home = await ports.home(caller.sandboxId);
  if (!act) {
    return json({ error: 'invalid_act' }, { status: Http.BadRequest });
  }

  if (!home || home.orgId !== caller.orgId) {
    return json({ error: 'not_running' }, { status: Http.Gone });
  }
  if (!(await ports.canEdit(caller.orgId, caller.userId))) {
    return json({ error: 'not_allowed' }, { status: Http.Forbidden });
  }

  return act(ports, { orgId: caller.orgId, userId: caller.userId, machineId: caller.sandboxId, home }, body);
}
