import { describe, expect, it } from 'vitest';
import { Stage } from '$lib/crm/stages';
import { EventKind } from '$lib/crm/types';
import { contact, event } from '$lib/crm/fixtures';
import { addContact, bookCall, editContact, importCsv, loadBoard, loadContact, logEvent, moveStage } from './use-cases';
import { memoryRepo } from './memory-repo';

const ORG = 'org-1';
const NOW = new Date('2026-12-10T12:00:00Z');
const form = (entries: Record<string, string>) => new URLSearchParams(entries);

describe('loadBoard', () => {
  it('returns the contacts by next action, the due list, the funnel and the tags', async () => {
    const repo = memoryRepo({
      contacts: [
        contact({ id: 'b', nextActionAt: '2026-12-20', tags: ['it'] }),
        contact({ id: 'a', nextActionAt: '2026-12-09', tags: ['agency', 'it'] }),
        contact({ id: 'c', stage: Stage.Replied, tags: ['agency'] })
      ]
    });

    const board = await loadBoard(repo, ORG, new URLSearchParams('stage=lead'), NOW);

    expect(board.contacts.map((row) => row.id)).toEqual(['a', 'b']);
    expect(board.due.map((row) => row.id)).toEqual(['a']);
    expect(board.today).toBe('2026-12-10');
    expect(board.tags).toEqual(['agency', 'it']);
    expect(board.funnel.steps.find((step) => step.stage === Stage.Replied)?.count).toBe(1);
  });
});

describe('loadContact', () => {
  it('returns the contact with its timeline, newest first', async () => {
    const repo = memoryRepo({ contacts: [contact({ id: 'a' })], events: [event({ id: '1', contactId: 'a', at: '2026-12-01T00:00:00Z' }), event({ id: '2', contactId: 'a', at: '2026-12-05T00:00:00Z' }), event({ id: '3', contactId: 'z' })] });

    const detail = await loadContact(repo, ORG, 'a');

    expect(detail?.events.map((row) => row.id)).toEqual(['2', '1']);
    expect(await loadContact(repo, ORG, 'missing')).toBeNull();
  });
});

describe('addContact', () => {
  it('saves a valid contact as a lead', async () => {
    const repo = memoryRepo();

    const outcome = await addContact(repo, ORG, form({ name: 'Marta', company: 'Studio' }));

    expect(outcome).toMatchObject({ ok: true });
    expect(repo.contacts[0]).toMatchObject({ name: 'Marta', stage: Stage.Lead });
  });

  it('refuses a bad form without touching the repository', async () => {
    const repo = memoryRepo();

    expect(await addContact(repo, ORG, form({ name: '' }))).toMatchObject({ ok: false });
    expect(repo.contacts).toHaveLength(0);
  });
});

describe('editContact', () => {
  it('updates the fields of a contact', async () => {
    const repo = memoryRepo({ contacts: [contact({ id: 'a', name: 'Old' })] });

    expect(await editContact(repo, ORG, 'a', form({ name: 'New', score: '5' }))).toEqual({ ok: true });
    expect(repo.contacts[0]).toMatchObject({ name: 'New', score: 5 });
  });

  it('says so when the contact does not exist', async () => {
    expect(await editContact(memoryRepo(), ORG, 'nope', form({ name: 'x' }))).toEqual({ ok: false, error: 'Contact not found.' });
  });
});

describe('moveStage', () => {
  it('changes the stage and writes a stage_change event', async () => {
    const repo = memoryRepo({ contacts: [contact({ id: 'a', stage: Stage.Lead })] });

    await moveStage(repo, ORG, 'a', Stage.Trial, NOW);

    expect(repo.contacts[0].stage).toBe(Stage.Trial);
    expect(repo.events).toEqual([expect.objectContaining({ contactId: 'a', kind: EventKind.StageChange, body: 'Lead → Trial', at: NOW.toISOString() })]);
  });

  it('writes nothing when the stage does not change', async () => {
    const repo = memoryRepo({ contacts: [contact({ id: 'a', stage: Stage.Lead })] });

    await moveStage(repo, ORG, 'a', Stage.Lead, NOW);

    expect(repo.events).toHaveLength(0);
  });
});

describe('logEvent', () => {
  it('logging an email stamps the last contact and moves a lead to contacted', async () => {
    const repo = memoryRepo({ contacts: [contact({ id: 'a' })] });

    expect(await logEvent(repo, ORG, 'a', form({ kind: 'email_sent', body: 'intro' }), NOW)).toEqual({ ok: true });

    expect(repo.contacts[0]).toMatchObject({ stage: Stage.Contacted, lastContactedAt: NOW.toISOString() });
    expect(repo.events.map((row) => row.kind)).toEqual([EventKind.EmailSent, EventKind.StageChange]);
  });

  it('logging a reply moves a contacted contact to replied but leaves the last contact alone', async () => {
    const repo = memoryRepo({ contacts: [contact({ id: 'a', stage: Stage.Contacted, lastContactedAt: '2026-12-01T00:00:00Z' })] });

    await logEvent(repo, ORG, 'a', form({ kind: 'reply' }), NOW);

    expect(repo.contacts[0]).toMatchObject({ stage: Stage.Replied, lastContactedAt: '2026-12-01T00:00:00Z' });
  });

  it('logging a note changes no stage', async () => {
    const repo = memoryRepo({ contacts: [contact({ id: 'a' })] });

    await logEvent(repo, ORG, 'a', form({ kind: 'note', body: 'hi' }), NOW);

    expect(repo.contacts[0].stage).toBe(Stage.Lead);
    expect(repo.events).toHaveLength(1);
  });

  it('refuses an unknown kind and an unknown contact', async () => {
    const repo = memoryRepo({ contacts: [contact({ id: 'a' })] });

    expect(await logEvent(repo, ORG, 'a', form({ kind: 'stage_change' }), NOW)).toMatchObject({ ok: false });
    expect(await logEvent(repo, ORG, 'zzz', form({ kind: 'note' }), NOW)).toEqual({ ok: false, error: 'Contact not found.' });
    expect(repo.events).toHaveLength(0);
  });
});

describe('bookCall', () => {
  it('moves to call booked and sets the next action to the call date', async () => {
    const repo = memoryRepo({ contacts: [contact({ id: 'a', stage: Stage.Replied })] });

    expect(await bookCall(repo, ORG, 'a', form({ next_action_at: '2026-12-15' }), NOW)).toEqual({ ok: true });

    expect(repo.contacts[0]).toMatchObject({ stage: Stage.CallBooked, nextAction: 'Call', nextActionAt: '2026-12-15' });
    expect(repo.events.map((row) => row.kind)).toEqual([EventKind.StageChange]);
  });

  it('needs a date', async () => {
    const repo = memoryRepo({ contacts: [contact({ id: 'a' })] });

    expect(await bookCall(repo, ORG, 'a', form({}), NOW)).toMatchObject({ ok: false });
  });
});

describe('importCsv', () => {
  const CSV = 'name,website,fit_1_5\nAcme,https://acme.test,4\nBeta,https://beta.test,2\n,,\n';

  it('adds new rows as leads', async () => {
    const repo = memoryRepo();

    expect(await importCsv(repo, ORG, CSV)).toEqual({ ok: true, added: 2, duplicates: 0, skipped: 0 });
    expect(repo.contacts.map((row) => row.name)).toEqual(['Acme', 'Beta']);
  });

  it('leaves out a website or email already in the list, however it is written', async () => {
    const repo = memoryRepo({ contacts: [contact({ website: 'HTTPS://acme.test/' })] });

    const outcome = await importCsv(repo, ORG, CSV);

    expect(outcome).toEqual({ ok: true, added: 1, duplicates: 1, skipped: 0 });
  });

  it('gives every new lead the first action day', async () => {
    const repo = memoryRepo();

    await importCsv(repo, ORG, CSV, '2026-12-15');

    expect(repo.contacts.map((row) => [row.stage, row.nextActionAt])).toEqual([
      [Stage.Lead, '2026-12-15'],
      [Stage.Lead, '2026-12-15']
    ]);
  });

  it('refuses a file with no rows', async () => {
    expect(await importCsv(memoryRepo(), ORG, 'name\n')).toEqual({ ok: false, error: 'No contacts found in the file.' });
  });
});
