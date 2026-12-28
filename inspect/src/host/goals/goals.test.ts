import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GoalOp, GOAL_REVIEW_DAYS, Term } from '../../goals/goals';
import { proposalInbox } from '../proposals/inbox';
import { listProposals } from '../proposals/proposal-store';
import { askStale, proposeGoal } from './goal-proposal';
import { GOALS_FILE, loadGoals, serializeGoals } from './goals-store';

const DAY_MS = 86_400_000;
const NO_VARIANTS = { has: async () => false, apply: async () => ({ ok: true as const }), discard: async () => undefined };
const ROUTINE = { name: 'Weekly signups', agent: 'designer', prompt: 'Refresh the signups', trigger: { kind: 'cron', schedule: '0 9 * * 1' } };
const VIEW = { id: 'signups', spec: { title: 'Signups', blocks: [{ kind: 'markdown', text: 'Nothing yet' }] } };

let root = '';

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'goals-'));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const read = (path: string) => readFile(join(root, path), 'utf8').catch(() => null);

const inbox = (allows = () => true) => proposalInbox(() => root, NO_VARIANTS, undefined, allows);

const propose = async (change: Parameters<typeof proposeGoal>[1]) => {
  const out = await proposeGoal(root, change, { agent: 'Designer' });
  if (!out.ok) {
    throw new Error(out.reason);
  }

  return out.proposal;
};

describe('project goals', () => {
  it('writes nothing until the person accepts, then writes goal, view and routine', async () => {
    const proposal = await propose({ op: GoalOp.Add, text: 'Grow signups', term: Term.Long, apps: ['posthog'], view: VIEW, routine: ROUTINE });

    expect(await read(GOALS_FILE)).toBeNull();
    expect(await read('.feega/views/signups.json')).toBeNull();
    expect(await read('.feega/routines/weekly-signups.json')).toBeNull();

    expect(await inbox().accept(proposal.id)).toEqual({ ok: true });
    expect(await loadGoals(root)).toMatchObject([{ text: 'Grow signups', term: Term.Long, apps: ['posthog'], view: 'signups', routine: 'weekly-signups' }]);
    expect(await read('.feega/views/signups.json')).toContain('Signups');
    expect(JSON.parse((await read('.feega/routines/weekly-signups.json'))!).enabled).toBe(true);
  });

  it('accepts a second proposal made before the first was accepted', async () => {
    const first = await propose({ op: GoalOp.Add, text: 'One' });
    const second = await propose({ op: GoalOp.Add, text: 'Two' });
    await inbox().accept(first.id);
    await inbox().accept(second.id);

    expect((await loadGoals(root)).map((goal) => goal.text)).toEqual(['One', 'Two']);
  });

  it('refuses a routine on a provider the person has not enabled', async () => {
    const proposal = await propose({ op: GoalOp.Add, text: 'Grow', routine: { ...ROUTINE, provider: 'opencode', model: 'x' } });

    expect(await inbox(() => false).accept(proposal.id)).toMatchObject({ ok: false });
    expect(await read(GOALS_FILE)).toBeNull();
    expect(await read('.feega/routines/weekly-signups.json')).toBeNull();
  });

  it('does not propose again what the person declined', async () => {
    const proposal = await propose({ op: GoalOp.Add, text: 'Grow' });
    await inbox().discard(proposal.id);

    expect(await proposeGoal(root, { op: GoalOp.Add, text: 'grow' }, { agent: 'Designer' })).toMatchObject({ ok: false });
  });

  it('asks about a goal left untouched, once, and writes nothing', async () => {
    await mkdir(join(root, '.feega'), { recursive: true });
    await writeFile(join(root, GOALS_FILE), serializeGoals([{ id: 'old', text: 'Old', term: Term.Short, at: 0, reviewedAt: 0, apps: [] }]));
    const before = await read(GOALS_FILE);
    const late = { now: () => GOAL_REVIEW_DAYS * DAY_MS };

    await askStale(root, { now: () => GOAL_REVIEW_DAYS * DAY_MS - 1 });
    expect(await listProposals(root)).toHaveLength(0);

    await askStale(root, late);
    await askStale(root, late);
    expect((await listProposals(root)).map((p) => p.line)).toEqual(['Still valid? Old']);
    expect(await read(GOALS_FILE)).toBe(before);
  });
});
