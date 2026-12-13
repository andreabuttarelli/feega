import { describe, expect, it } from 'vitest';
import { CostStatus, InfluencerEventKind, InfluencerStage, Platform } from '$lib/crm/influencers';
import { influencer } from '$lib/crm/fixtures';
import { TemplateAudience } from '$lib/crm/email-templates';
import { createTemplate, editInfluencer, editTemplate, importInfluencers, markSent, prepareEmail, removeTemplate, seedTemplates, loadInfluencer, loadInfluencers, logInfluencerEvent, moveInfluencer, setInfluencerCost } from './influencer-use-cases';
import { memoryRepo } from './memory-repo';

const ORG = 'org-1';
const NOW = new Date('2026-12-13T09:00:00Z');
const form = (entries: Record<string, string>) => new URLSearchParams(entries);

describe('loadInfluencers', () => {
  it('returns the filtered rows by fit then cost, and the budget over every row', async () => {
    const repo = memoryRepo({
      influencers: [
        influencer({ id: 'a', platform: Platform.Podcast, fitScore: 3, costEur: 10, costStatus: CostStatus.Public }),
        influencer({ id: 'b', platform: Platform.Podcast, fitScore: 5, costEur: 90, costStatus: CostStatus.Public, stage: InfluencerStage.Booked }),
        influencer({ id: 'c', platform: Platform.Youtube, fitScore: 5, costEur: 20, costStatus: CostStatus.Public })
      ]
    });

    const board = await loadInfluencers(repo, ORG, new URLSearchParams('platform=podcast'));

    expect(board.influencers.map((row) => row.id)).toEqual(['b', 'a']);
    expect(board.budget).toMatchObject({ spent: 90, left: 60, over: false });
    expect(board.total).toBe(3);
  });
});

describe('loadInfluencer', () => {
  it('returns the creator with its events, newest first, and null when missing', async () => {
    const repo = memoryRepo({ influencers: [influencer({ id: 'a' })] });
    await repo.addInfluencerEvent(ORG, { influencerId: 'a', kind: InfluencerEventKind.Note, body: 'old', at: '2026-12-01T00:00:00Z' });
    await repo.addInfluencerEvent(ORG, { influencerId: 'a', kind: InfluencerEventKind.Reply, body: 'new', at: '2026-12-05T00:00:00Z' });
    await repo.addInfluencerEvent(ORG, { influencerId: 'z', kind: InfluencerEventKind.Note, body: 'other', at: '2026-12-06T00:00:00Z' });

    const detail = await loadInfluencer(repo, ORG, 'a');

    expect(detail?.events.map((row) => row.body)).toEqual(['new', 'old']);
    expect(await loadInfluencer(repo, ORG, 'zzz')).toBeNull();
  });
});

describe('editInfluencer', () => {
  it('saves the details and keeps the stage', async () => {
    const repo = memoryRepo({ influencers: [influencer({ id: 'a', stage: InfluencerStage.Quoted })] });

    expect(await editInfluencer(repo, ORG, 'a', form({ name: 'Ana', platform: 'podcast', notes: 'call her' }))).toEqual({ ok: true });
    expect(repo.influencers[0]).toMatchObject({ name: 'Ana', platform: Platform.Podcast, notes: 'call her', stage: InfluencerStage.Quoted });
  });

  it('refuses a bad form and a missing creator', async () => {
    const repo = memoryRepo({ influencers: [influencer({ id: 'a' })] });

    expect(await editInfluencer(repo, ORG, 'a', form({ name: '', platform: 'x' }))).toMatchObject({ ok: false });
    expect(await editInfluencer(repo, ORG, 'zzz', form({ name: 'Ana', platform: 'x' }))).toEqual({ ok: false, error: 'Influencer not found.' });
  });
});

describe('moveInfluencer', () => {
  it('moves the stage', async () => {
    const repo = memoryRepo({ influencers: [influencer({ id: 'a' })] });

    expect(await moveInfluencer(repo, ORG, 'a', form({ stage: 'booked' }))).toEqual({ ok: true });
    expect(repo.influencers[0].stage).toBe(InfluencerStage.Booked);
  });

  it('refuses an unknown stage and a missing creator', async () => {
    const repo = memoryRepo({ influencers: [influencer({ id: 'a' })] });

    expect(await moveInfluencer(repo, ORG, 'a', form({ stage: 'won' }))).toMatchObject({ ok: false });
    expect(await moveInfluencer(repo, ORG, 'zzz', form({ stage: 'booked' }))).toMatchObject({ ok: false });
  });
});

describe('setInfluencerCost', () => {
  it('sets the amount and the status', async () => {
    const repo = memoryRepo({ influencers: [influencer({ id: 'a' })] });

    expect(await setInfluencerCost(repo, ORG, 'a', form({ cost_eur: '70', cost_status: 'public' }))).toEqual({ ok: true });
    expect(repo.influencers[0]).toMatchObject({ costEur: 70, costStatus: CostStatus.Public });
  });

  it('refuses a bad amount without touching the row', async () => {
    const repo = memoryRepo({ influencers: [influencer({ id: 'a', costEur: 5 })] });

    expect(await setInfluencerCost(repo, ORG, 'a', form({ cost_eur: '-1', cost_status: 'public' }))).toMatchObject({ ok: false });
    expect(repo.influencers[0].costEur).toBe(5);
  });
});

describe('logInfluencerEvent', () => {
  it('writes the event and stamps the last contact when an email was sent', async () => {
    const repo = memoryRepo({ influencers: [influencer({ id: 'a' })] });

    await logInfluencerEvent(repo, ORG, 'a', form({ kind: 'email_sent', body: 'intro' }), NOW);
    await logInfluencerEvent(repo, ORG, 'a', form({ kind: 'note', body: 'thinking' }), NOW);

    expect(repo.influencerEvents.map((row) => row.kind)).toEqual([InfluencerEventKind.EmailSent, InfluencerEventKind.Note]);
    expect(repo.influencers[0].lastContactedAt).toBe('2026-12-13T09:00:00.000Z');
  });

  it('does not stamp the last contact for a note, and refuses a missing creator or kind', async () => {
    const repo = memoryRepo({ influencers: [influencer({ id: 'a' })] });

    await logInfluencerEvent(repo, ORG, 'a', form({ kind: 'note', body: 'x' }), NOW);

    expect(repo.influencers[0].lastContactedAt).toBeNull();
    expect(await logInfluencerEvent(repo, ORG, 'zzz', form({ kind: 'note' }), NOW)).toMatchObject({ ok: false });
    expect(await logInfluencerEvent(repo, ORG, 'a', form({ kind: 'call' }), NOW)).toMatchObject({ ok: false });
  });
});

describe('importInfluencers', () => {
  const json = (rows: object[]) => JSON.stringify(rows);

  it('adds the creators of a JSON array as to contact', async () => {
    const repo = memoryRepo();

    const outcome = await importInfluencers(repo, ORG, json([{ name: 'Ana', platform: 'podcast', url: 'https://ana.test/' }, { name: 'Bo', platform: 'x' }, { name: 'bad' }]));

    expect(outcome).toEqual({ ok: true, added: 2, duplicates: 0, skipped: 1 });
    expect(repo.influencers.map((row) => [row.name, row.stage])).toEqual([['Ana', InfluencerStage.ToContact], ['Bo', InfluencerStage.ToContact]]);
  });

  it('skips a creator whose url is already in the list, or repeated in the file', async () => {
    const repo = memoryRepo({ influencers: [influencer({ id: 'a', url: 'https://www.ana.test' })] });

    const outcome = await importInfluencers(repo, ORG, json([{ name: 'Ana again', platform: 'podcast', url: 'https://ana.test/' }, { name: 'Bo', platform: 'x', url: 'https://bo.test' }, { name: 'Bo too', platform: 'x', url: 'https://BO.test' }]));

    expect(outcome).toEqual({ ok: true, added: 1, duplicates: 2, skipped: 0 });
  });

  it('skips a creator with no url when the same name is already on the same platform', async () => {
    const repo = memoryRepo({ influencers: [influencer({ id: 'a', name: 'Ana', platform: Platform.Podcast })] });

    const outcome = await importInfluencers(repo, ORG, json([{ name: 'ana', platform: 'podcast' }, { name: 'Ana', platform: 'youtube' }]));

    expect(outcome).toMatchObject({ added: 1, duplicates: 1 });
  });

  it('says so when the text holds no creators', async () => {
    expect(await importInfluencers(memoryRepo(), ORG, 'nope')).toEqual({ ok: false, error: 'No influencers found. Paste a JSON array.' });
  });
});

describe('templates', () => {
  it('seeds the three starting templates once', async () => {
    const repo = memoryRepo();

    expect(await seedTemplates(repo, ORG)).toEqual({ ok: true });
    expect(await seedTemplates(repo, ORG)).toEqual({ ok: true });

    expect(repo.templates.map((row) => row.name)).toEqual(['Ask price', 'Book at listed price', 'Follow-up']);
  });

  it('creates, edits and deletes a template', async () => {
    const repo = memoryRepo();

    expect(await createTemplate(repo, ORG, form({ name: 'Hi', audience: 'lead', subject: 'S', body: 'B' }))).toMatchObject({ ok: true });
    const id = repo.templates[0].id;
    expect(await editTemplate(repo, ORG, id, form({ name: 'Hello', audience: 'lead', subject: 'S2', body: 'B' }))).toEqual({ ok: true });
    expect(repo.templates[0]).toMatchObject({ name: 'Hello', subject: 'S2' });
    expect(await editTemplate(repo, ORG, 'zzz', form({ name: 'x', audience: 'lead', subject: 's', body: 'b' }))).toEqual({ ok: false, error: 'Template not found.' });
    expect(await createTemplate(repo, ORG, form({ name: '' }))).toMatchObject({ ok: false });

    expect(await removeTemplate(repo, ORG, id)).toEqual({ ok: true });
    expect(repo.templates).toEqual([]);
    expect(await removeTemplate(repo, ORG, id)).toEqual({ ok: false, error: 'Template not found.' });
  });
});

describe('prepareEmail', () => {
  it('renders the template for the influencer', async () => {
    const repo = memoryRepo({ influencers: [influencer({ id: 'a', name: 'Ana', platform: Platform.Podcast })] });
    await repo.insertTemplates(ORG, [{ name: 'T', audience: TemplateAudience.Influencer, subject: 'A {format}', body: 'Hi {name} on {channel}' }]);

    const outcome = await prepareEmail(repo, ORG, 'a', repo.templates[0].id);

    expect(outcome).toEqual({ ok: true, email: { subject: 'A podcast ad', body: 'Hi Ana on Podcast' } });
  });

  it('refuses a missing influencer or template', async () => {
    const repo = memoryRepo({ influencers: [influencer({ id: 'a' })] });

    expect(await prepareEmail(repo, ORG, 'a', 'zzz')).toEqual({ ok: false, error: 'Template not found.' });
    expect(await prepareEmail(repo, ORG, 'zzz', 'zzz')).toEqual({ ok: false, error: 'Influencer not found.' });
  });
});

describe('markSent', () => {
  it('logs the email, stamps the contact and asks the price when it is unknown', async () => {
    const repo = memoryRepo({ influencers: [influencer({ id: 'a', costStatus: CostStatus.Unknown })] });

    expect(await markSent(repo, ORG, 'a', form({ subject: 'Hello', body: 'Hi' }), NOW)).toEqual({ ok: true });

    expect(repo.influencerEvents[0]).toMatchObject({ kind: InfluencerEventKind.EmailSent, body: 'Hello\n\nHi' });
    expect(repo.influencers[0]).toMatchObject({ stage: InfluencerStage.AskedPrice, lastContactedAt: '2026-12-13T09:00:00.000Z' });
  });

  it('keeps the stage when the cost is known or the creator is further along', async () => {
    const repo = memoryRepo({
      influencers: [influencer({ id: 'a', costStatus: CostStatus.Public }), influencer({ id: 'b', costStatus: CostStatus.Unknown, stage: InfluencerStage.Booked })]
    });

    await markSent(repo, ORG, 'a', form({ subject: 's', body: 'b' }), NOW);
    await markSent(repo, ORG, 'b', form({ subject: 's', body: 'b' }), NOW);

    expect(repo.influencers.map((row) => row.stage)).toEqual([InfluencerStage.ToContact, InfluencerStage.Booked]);
  });

  it('refuses a missing influencer', async () => {
    expect(await markSent(memoryRepo(), ORG, 'zzz', form({ subject: 's' }), NOW)).toEqual({ ok: false, error: 'Influencer not found.' });
  });
});
