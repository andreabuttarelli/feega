import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { Stage } from '$lib/crm/stages';
import { EventKind } from '$lib/crm/types';
import { contact } from '$lib/crm/fixtures';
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
const today = await import('./+page.server');
const list = await import('./contacts/+page.server');
const detail = await import('./contacts/[id]/+page.server');
const pipeline = await import('./pipeline/+page.server');
const csvImport = await import('./import/+page.server');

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
const get = (query = '', user: User | null = BOSS, id = 'a') => ({ url: new URL(`http://localhost/app/admin/crm${query}`), params: { id }, locals: locals(user), parent: async () => ({}) });
const run = (fn: unknown, event: object) => (fn as (event: object) => Promise<any>)(event);

beforeEach(() => {
  adminEmails.value = 'boss@feega.app';
  repo.current = memoryRepo({ contacts: [contact({ id: 'a', name: 'Marta', nextActionAt: '2000-01-01', tags: ['agency'] })] });
});

describe('today page', () => {
  it('returns what is due', async () => {
    const data = await run(today.load, get());

    expect(data.unavailable).toBe(false);
    expect(data.board.due.map((row: { id: string }) => row.id)).toEqual(['a']);
  });

  it('says the tables are not in the database yet', async () => {
    repo.current.listContacts = async () => {
      throw { code: '42P01' };
    };

    expect((await run(today.load, get())).unavailable).toBe(true);
  });

  it('answers 404 to a non-admin and sends a signed-out visitor to login', async () => {
    expect(isHttpError(await run(today.load, get('', STRANGER)).catch((e: unknown) => e), 404)).toBe(true);
    expect(isRedirect(await run(today.load, get('', null)).catch((e: unknown) => e))).toBe(true);
  });
});

describe('contacts page', () => {
  it('lists the contacts with the filters in the url', async () => {
    expect((await run(list.load, get('/contacts?tag=agency'))).board.contacts).toHaveLength(1);
    expect((await run(list.load, get('/contacts?stage=trial'))).board.contacts).toEqual([]);
  });

  it('create saves the contact and opens its page', async () => {
    const result = await run(list.actions.create, post({ name: 'Ana', company: 'Solo' })).catch((e: unknown) => e);

    expect(isRedirect(result)).toBe(true);
    expect(result.location).toBe(`/app/admin/crm/contacts/${repo.current.contacts[1].id}`);
    expect(repo.current.contacts[1]).toMatchObject({ name: 'Ana', stage: Stage.Lead });
  });

  it('create answers 400 with the reason when the form is wrong', async () => {
    const result = await run(list.actions.create, post({ name: '' }));

    expect(result.status).toBe(400);
    expect(result.data.error).toBe('Name is required.');
  });

  it('create answers 404 to a non-admin', async () => {
    expect(isHttpError(await run(list.actions.create, post({ name: 'x' }, STRANGER)).catch((e: unknown) => e), 404)).toBe(true);
    expect(repo.current.contacts).toHaveLength(1);
  });
});

describe('contact page', () => {
  it('loads the contact with its timeline', async () => {
    await repo.current.addEvent('org-1', { contactId: 'a', kind: EventKind.Note, body: 'hi', at: '2026-12-01T00:00:00Z' });

    const data = await run(detail.load, get('/contacts/a'));

    expect(data.selected.contact.id).toBe('a');
    expect(data.selected.events).toHaveLength(1);
  });

  it('answers 404 for a contact that does not exist', async () => {
    expect(isHttpError(await run(detail.load, get('/contacts/zzz', BOSS, 'zzz')).catch((e: unknown) => e), 404)).toBe(true);
  });

  it('update edits the contact', async () => {
    expect(await run(detail.actions.update, post({ name: 'Marta R.', score: '5' }))).toEqual({ ok: true });
    expect(repo.current.contacts[0]).toMatchObject({ name: 'Marta R.', score: 5 });
  });

  it('log writes the event and moves the stage', async () => {
    await run(detail.actions.log, post({ kind: 'email_sent', body: 'intro' }));

    expect(repo.current.contacts[0].stage).toBe(Stage.Contacted);
    expect(repo.current.events.map((row) => row.kind)).toEqual([EventKind.EmailSent, EventKind.StageChange]);
  });

  it('move changes the stage and writes the stage change', async () => {
    await run(detail.actions.move, post({ stage: 'trial' }));

    expect(repo.current.contacts[0].stage).toBe(Stage.Trial);
    expect(repo.current.events[0].kind).toBe(EventKind.StageChange);
  });

  it('book sets the demo date', async () => {
    await run(detail.actions.book, post({ next_action_at: '2026-12-20' }));

    expect(repo.current.contacts[0]).toMatchObject({ stage: Stage.CallBooked, nextAction: 'Demo', nextActionAt: '2026-12-20' });
  });

  it('every action answers 404 to a non-admin before touching the repository', async () => {
    for (const name of ['update', 'log', 'move', 'book'] as const) {
      expect(isHttpError(await run(detail.actions[name], post({ name: 'x' }, STRANGER)).catch((e: unknown) => e), 404)).toBe(true);
    }
    expect(repo.current.events).toHaveLength(0);
  });
});

describe('pipeline page', () => {
  it('returns the funnel', async () => {
    const data = await run(pipeline.load, get('/pipeline'));

    expect(data.board.funnel.steps.find((step: { stage: Stage }) => step.stage === Stage.Lead).count).toBe(1);
  });
});

describe('import page', () => {
  it('offers Tuesday 15 December 2026 as the first action day', async () => {
    expect((await run(csvImport.load, get('/import'))).firstDay).toBe('2026-12-15');
  });

  it('adds the rows of an uploaded csv as leads due on that day', async () => {
    const file = new File(['name,website\nAcme,https://acme.test\n'], 'leads.csv', { type: 'text/csv' });

    const result = await run(csvImport.actions.import, post({ file, next_action_at: '2026-12-15' }));

    expect(result).toEqual({ ok: true, added: 1, duplicates: 0, skipped: 0 });
    expect(repo.current.contacts[1]).toMatchObject({ name: 'Acme', stage: Stage.Lead, nextActionAt: '2026-12-15' });
  });

  it('answers 400 when no file is sent and 404 to a non-admin', async () => {
    expect((await run(csvImport.actions.import, post({}))).status).toBe(400);
    expect(isHttpError(await run(csvImport.actions.import, post({}, STRANGER)).catch((e: unknown) => e), 404)).toBe(true);
  });
});
