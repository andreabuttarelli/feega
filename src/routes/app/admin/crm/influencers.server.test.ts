import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import { CostStatus, InfluencerEventKind, InfluencerStage, Platform } from '$lib/crm/influencers';
import { TemplateAudience } from '$lib/crm/email-templates';
import { influencer } from '$lib/crm/fixtures';
import type { MemoryRepo } from '$lib/server/crm/memory-repo';

const adminEmails = vi.hoisted(() => ({ value: 'boss@feega.app' as string | undefined }));
const repo = vi.hoisted(() => ({ current: null as unknown as MemoryRepo }));

vi.mock('$env/dynamic/private', () => ({
  env: {
    get ADMIN_EMAILS() {
      return adminEmails.value;
    }
  }
}));
vi.mock('$lib/server/crm/supabase-repo', () => ({
  crmRepo: new Proxy({}, { get: (_target, name) => (repo.current as unknown as Record<string, unknown>)[name as string] })
}));

const { memoryRepo } = await import('$lib/server/crm/memory-repo');
const list = await import('./influencers/+page.server');
const detail = await import('./influencers/[id]/+page.server');
const simulate = await import('./influencers/simulate/+page.server');
const templates = await import('./templates/+page.server');

type User = { id: string; email: string; email_confirmed_at?: string };
const BOSS: User = { id: 'u1', email: 'boss@feega.app', email_confirmed_at: '2026-01-01T00:00:00Z' };
const STRANGER: User = { id: 'u2', email: 'x@y.com' };
const locals = (user: User | null) => ({ safeGetSession: async () => ({ session: user ? {} : null, user }) });
const formOf = (entries: Record<string, string | File>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(entries)) {
    data.set(name, value);
  }

  return data;
};
const post = (entries: Record<string, string | File>, user: User | null = BOSS, id = 'a') => ({ locals: locals(user), params: { id }, request: { formData: async () => formOf(entries) } });
const get = (query = '', user: User | null = BOSS, id = 'a') => ({ url: new URL(`http://localhost/app/admin/crm/influencers${query}`), params: { id }, locals: locals(user), parent: async () => ({}) });
const run = (fn: unknown, event: object) => (fn as (event: object) => Promise<any>)(event);

beforeEach(() => {
  adminEmails.value = 'boss@feega.app';
  repo.current = memoryRepo({
    influencers: [
      influencer({ id: 'a', name: 'Ana', platform: Platform.Podcast, fitScore: 4, costEur: 90, costStatus: CostStatus.Public, stage: InfluencerStage.Booked }),
      influencer({ id: 'b', name: 'Bo', platform: Platform.Youtube, fitScore: 5 })
    ]
  });
});

describe('influencers page', () => {
  it('returns the rows by fit with the budget spent on booked ones', async () => {
    const data = await run(list.load, get());

    expect(data.unavailable).toBe(false);
    expect(data.board.influencers.map((row: { id: string }) => row.id)).toEqual(['b', 'a']);
    expect(data.board.budget).toMatchObject({ spent: 90, limit: 150 });
  });

  it('filters by the platform and the cost status in the url', async () => {
    expect((await run(list.load, get('?platform=podcast'))).board.influencers).toHaveLength(1);
    expect((await run(list.load, get('?cost_status=unknown'))).board.influencers.map((row: { id: string }) => row.id)).toEqual(['b']);
  });

  it('says the tables are not in the database yet', async () => {
    repo.current.listInfluencers = async () => {
      throw { code: '42P01' };
    };

    expect((await run(list.load, get())).unavailable).toBe(true);
  });

  it('stage moves the creator', async () => {
    expect(await run(list.actions.stage, post({ id: 'b', stage: 'quoted' }))).toEqual({ ok: true });
    expect(repo.current.influencers[1].stage).toBe(InfluencerStage.Quoted);
  });

  it('cost sets the amount and the status of one creator', async () => {
    expect(await run(list.actions.cost, post({ id: 'b', cost_eur: '45', cost_status: 'public' }))).toEqual({ ok: true });
    expect(repo.current.influencers[1]).toMatchObject({ costEur: 45, costStatus: CostStatus.Public });
  });

  it('cost answers 400 with the reason for a bad amount', async () => {
    const result = await run(list.actions.cost, post({ id: 'b', cost_eur: '-3', cost_status: 'public' }));

    expect(result.status).toBe(400);
    expect(result.data.error).toBe('Cost is a positive number.');
  });

  it('import adds the creators of pasted JSON', async () => {
    const json = JSON.stringify([{ name: 'Cy', platform: 'newsletter', cost_eur: 60, cost_status: 'public', fit_score: 3 }]);

    expect(await run(list.actions.import, post({ json }))).toEqual({ ok: true, added: 1, duplicates: 0, skipped: 0 });
    expect(repo.current.influencers[2]).toMatchObject({ name: 'Cy', stage: InfluencerStage.ToContact, costEur: 60 });
  });

  it('import reads an uploaded file when nothing is pasted', async () => {
    const file = new File([JSON.stringify([{ name: 'Di', platform: 'x' }])], 'influencers.json', { type: 'application/json' });

    expect(await run(list.actions.import, post({ file }))).toMatchObject({ ok: true, added: 1 });
  });

  it('import answers 400 when there is nothing to read', async () => {
    expect((await run(list.actions.import, post({}))).status).toBe(400);
    expect((await run(list.actions.import, post({ json: 'nope' }))).status).toBe(400);
  });

  it('every action and the load answer 404 to a non-admin before touching the repository', async () => {
    for (const name of ['stage', 'cost', 'import'] as const) {
      expect(isHttpError(await run(list.actions[name], post({ id: 'b', stage: 'booked' }, STRANGER)).catch((e: unknown) => e), 404)).toBe(true);
    }
    expect(isHttpError(await run(list.load, get('', STRANGER)).catch((e: unknown) => e), 404)).toBe(true);
    expect(repo.current.influencers[1].stage).toBe(InfluencerStage.ToContact);
  });
});

describe('influencer page', () => {
  it('loads the creator with its events', async () => {
    await repo.current.addInfluencerEvent('org-1', { influencerId: 'a', kind: InfluencerEventKind.Note, body: 'hi', at: '2026-12-01T00:00:00Z' });

    const data = await run(detail.load, get('/a'));

    expect(data.selected.influencer.id).toBe('a');
    expect(data.selected.events).toHaveLength(1);
  });

  it('answers 404 for a creator that does not exist', async () => {
    expect(isHttpError(await run(detail.load, get('/zzz', BOSS, 'zzz')).catch((e: unknown) => e), 404)).toBe(true);
  });

  it('update saves the details and the notes', async () => {
    expect(await run(detail.actions.update, post({ name: 'Ana R.', platform: 'podcast', notes: 'warm intro via Luca' }))).toEqual({ ok: true });
    expect(repo.current.influencers[0]).toMatchObject({ name: 'Ana R.', notes: 'warm intro via Luca', stage: InfluencerStage.Booked });
  });

  it('log adds an event and stamps the last contact on an email', async () => {
    await run(detail.actions.log, post({ kind: 'email_sent', body: 'asked the price' }));

    expect(repo.current.influencerEvents.map((row) => row.kind)).toEqual([InfluencerEventKind.EmailSent]);
    expect(repo.current.influencers[0].lastContactedAt).not.toBeNull();
  });

  it('every action answers 404 to a non-admin before touching the repository', async () => {
    for (const name of ['update', 'log'] as const) {
      expect(isHttpError(await run(detail.actions[name], post({ name: 'x', platform: 'x', kind: 'note' }, STRANGER)).catch((e: unknown) => e), 404)).toBe(true);
    }
    expect(repo.current.influencerEvents).toHaveLength(0);
  });
});

describe('prepare email and mark as sent', () => {
  const template = { id: 't1', name: 'Ask', audience: TemplateAudience.Influencer, subject: 'A {format} for {name}', body: 'Hi {name} on {channel}', createdAt: '', updatedAt: '' };

  beforeEach(() => {
    repo.current.templates.push(template);
  });

  it('the detail load brings the influencer templates', async () => {
    expect((await run(detail.load, get('/b', BOSS, 'b'))).templates.map((row: { id: string }) => row.id)).toEqual(['t1']);
  });

  it('prepare renders the chosen template for the creator and sends nothing', async () => {
    const result = await run(detail.actions.prepare, post({ template_id: 't1' }, BOSS, 'a'));

    expect(result).toEqual({ ok: true, email: { subject: 'A podcast ad for Ana', body: 'Hi Ana on Podcast' } });
    expect(repo.current.influencerEvents).toEqual([]);
  });

  it('prepare answers 400 for a template that does not exist', async () => {
    expect((await run(detail.actions.prepare, post({ template_id: 'zzz' }, BOSS, 'a'))).status).toBe(400);
  });

  it('sent logs the email, stamps the contact and moves a creator with no known price to asked price', async () => {
    expect(await run(detail.actions.sent, post({ subject: 'Hello', body: 'Hi' }, BOSS, 'b'))).toEqual({ ok: true });

    expect(repo.current.influencerEvents[0]).toMatchObject({ influencerId: 'b', kind: InfluencerEventKind.EmailSent });
    expect(repo.current.influencers[1]).toMatchObject({ stage: InfluencerStage.AskedPrice });
    expect(repo.current.influencers[1].lastContactedAt).not.toBeNull();
  });

  it('both actions answer 404 to a non-admin', async () => {
    for (const name of ['prepare', 'sent'] as const) {
      expect(isHttpError(await run(detail.actions[name], post({ template_id: 't1' }, STRANGER)).catch((e: unknown) => e), 404)).toBe(true);
    }
    expect(repo.current.influencerEvents).toEqual([]);
  });
});

describe('templates page', () => {
  const fields = { name: 'Hi', audience: 'lead', subject: 'S', body: 'B' };

  it('loads the templates and the creators for the preview', async () => {
    const data = await run(templates.load, get('/templates'));

    expect(data.templates).toEqual([]);
    expect(data.influencers.map((row: { name: string }) => row.name)).toEqual(['Ana', 'Bo']);
  });

  it('seed adds the three starting templates', async () => {
    await run(templates.actions.seed, post({}));

    expect(repo.current.templates).toHaveLength(3);
  });

  it('create, update and delete go through the repository', async () => {
    expect(await run(templates.actions.create, post(fields))).toEqual({ ok: true });
    const id = repo.current.templates[0].id;
    expect(await run(templates.actions.update, post({ ...fields, id, name: 'Hello' }))).toEqual({ ok: true });
    expect(repo.current.templates[0].name).toBe('Hello');
    expect(await run(templates.actions.delete, post({ id }))).toEqual({ ok: true });
    expect(repo.current.templates).toEqual([]);
  });

  it('create answers 400 with the reason for a bad form', async () => {
    const result = await run(templates.actions.create, post({ ...fields, subject: '' }));

    expect(result.status).toBe(400);
    expect(result.data.error).toBe('Subject is required.');
  });

  it('answers 404 to a non-admin on every action', async () => {
    for (const name of ['create', 'update', 'delete', 'seed'] as const) {
      expect(isHttpError(await run(templates.actions[name], post(fields, STRANGER)).catch((e: unknown) => e), 404)).toBe(true);
    }
    expect(repo.current.templates).toEqual([]);
  });
});

describe('simulate page', () => {
  beforeEach(() => {
    repo.current = memoryRepo({
      influencers: [
        influencer({ id: 'a', name: 'Ana', platform: Platform.Newsletter, reach: 10_000, costEur: 100, costStatus: CostStatus.Public }),
        influencer({ id: 'b', name: 'Bo', platform: Platform.Newsletter, reach: 10_000, costEur: 90, costStatus: CostStatus.Estimated }),
        influencer({ id: 'c', name: 'Cy', platform: Platform.Youtube })
      ]
    });
  });

  it('picks the best placements inside the default 150 euro budget', async () => {
    const data = await run(simulate.load, get('/simulate'));

    expect(data.unavailable).toBe(false);
    expect(data.options).toEqual({ budget: 150, includeEstimated: false, pins: {} });
    expect(data.result.chosen.map((row: { id: string }) => row.id)).toEqual(['a']);
    expect(data.result.left).toBe(50);
  });

  it('reads the budget, the estimated toggle and the pins from the url', async () => {
    const data = await run(simulate.load, get('/simulate?budget=300&estimated=on&in=b'));

    expect(data.result.chosen.map((row: { id: string }) => row.id).sort()).toEqual(['a', 'b']);
    expect(data.result.totals.cost).toBe(190);
  });

  it('a pin out removes the creator', async () => {
    expect((await run(simulate.load, get('/simulate?out=a'))).result.chosen).toEqual([]);
  });

  it('says the tables are not in the database yet, and answers 404 to a non-admin', async () => {
    repo.current.listInfluencers = async () => {
      throw { code: '42P01' };
    };

    expect((await run(simulate.load, get('/simulate'))).unavailable).toBe(true);
    expect(isHttpError(await run(simulate.load, get('/simulate', STRANGER)).catch((e: unknown) => e), 404)).toBe(true);
  });
});
