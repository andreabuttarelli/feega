import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import { Stage } from '$lib/crm/stages';
import { EventKind } from '$lib/crm/types';
import { CostStatus, InfluencerEventKind, InfluencerStage, Platform } from '$lib/crm/influencers';
import { budgetOf } from '$lib/crm/influencer-board';
import { TemplateAudience } from '$lib/crm/email-templates';
import { contact, event, influencer } from '$lib/crm/fixtures';
import { funnelOf } from '$lib/crm/funnel';

const url = vi.hoisted(() => ({ value: new URL('http://localhost/app/admin/crm/contacts') }));

vi.mock('$app/stores', () => ({ page: { subscribe: (run: (value: unknown) => void) => (run({ url: url.value }), () => {}) } }));
vi.mock('$app/forms', () => ({ enhance: () => ({ destroy() {} }) }));

const { default: Today } = await import('./+page.svelte');
const { default: Contacts } = await import('./contacts/+page.svelte');
const { default: Detail } = await import('./contacts/[id]/+page.svelte');
const { default: Pipeline } = await import('./pipeline/+page.svelte');
const { default: Import } = await import('./import/+page.svelte');
const { default: Influencers } = await import('./influencers/+page.svelte');
const { default: InfluencerDetail } = await import('./influencers/[id]/+page.svelte');
const { default: Simulate } = await import('./influencers/simulate/+page.svelte');
const { default: Templates } = await import('./templates/+page.svelte');

const TODAY = '2026-12-12';
const rows = [
  contact({ id: 'a', name: 'Marta Rossi', company: 'Studio Nove', stage: Stage.Replied, nextAction: 'Send demo', nextActionAt: '2026-12-10', score: 5, tags: ['agency'] }),
  contact({ id: 'b', name: 'Pixel Co', stage: Stage.Lead, nextActionAt: '2026-12-20', score: 2 })
];
const events = [event({ id: 'e1', contactId: 'a', kind: EventKind.Reply, body: 'Wants a demo' })];
const board = { today: TODAY, contacts: rows, due: [rows[0]], tags: ['agency'], funnel: funnelOf(rows, events, new Date('2026-12-12T10:00:00Z')), total: 2 };
const html = (component: unknown, data: object, form: object | null = null) => render(component as typeof Today, { props: { data, form } as never }).body;

describe('crm pages', () => {
  it('today shows what is due, with the overdue date marked and a link to the contact', () => {
    const body = html(Today, { unavailable: false, board });

    expect(body).toContain('data-testid="crm-today"');
    expect(body).toContain('when overdue');
    expect(body).toContain('/app/admin/crm/contacts/a');
  });

  it('contacts shows the filters and the table with stage pills', () => {
    const body = html(Contacts, { unavailable: false, board });

    expect(body).toContain('data-testid="crm-filters"');
    expect(body).toContain('data-stage="replied"');
    expect(body).toContain('Studio Nove');
  });

  it('a contact shows the quick buttons, the editable fields and the timeline', () => {
    const body = html(Detail, { unavailable: false, today: TODAY, selected: { contact: rows[0], events } });

    for (const text of ['Log email sent', 'Log reply', 'Book call', 'Move to stage', 'data-testid="crm-fields"', 'Wants a demo']) {
      expect(body).toContain(text);
    }
  });

  it('pipeline shows the funnel, the reply rate and the calls of the week', () => {
    const body = html(Pipeline, { unavailable: false, board });

    for (const text of ['data-testid="crm-funnel"', 'Replies ÷ contacted', 'Calls this week']) {
      expect(body).toContain(text);
    }
  });

  it('import offers the file and the first action day', () => {
    const body = html(Import, { firstDay: '2026-12-15' }, { ok: true, added: 3, duplicates: 1, skipped: 0 });

    expect(body).toContain('value="2026-12-15"');
    expect(body).toContain('Added 3');
  });

  it('every page says the database update is missing when the tables are not there', () => {
    for (const component of [Today, Contacts, Pipeline]) {
      expect(html(component, { unavailable: true })).toContain('data-testid="crm-unavailable"');
    }
  });

  const creators = [
    influencer({ id: 'i1', name: 'Ana Pod', platform: Platform.Podcast, audience: '20k listeners', fitScore: 5, costEur: 120, costStatus: CostStatus.Public, stage: InfluencerStage.Booked, contactEmail: 'ana@pod.test' }),
    influencer({ id: 'i2', name: 'Bo Tube', platform: Platform.Youtube, costStatus: CostStatus.Asked, contactUrl: 'https://bo.test/contact' })
  ];
  const template = { id: 't1', name: 'Ask price', audience: TemplateAudience.Influencer, subject: 'A {format} for {name}', body: 'Hi {name}', createdAt: '', updatedAt: '' };

  it('influencers shows the budget, the filters and the rows with their cost and stage', () => {
    url.value = new URL('http://localhost/app/admin/crm/influencers');
    const body = html(Influencers, { unavailable: false, board: { influencers: creators, budget: budgetOf(creators), total: 2 } });

    for (const text of ['data-testid="crm-budget"', 'value="120"', 'of €150', 'data-testid="crm-influencer-filters"', 'Ana Pod', '20k listeners', 'ana@pod.test', 'Contact page', 'data-stage="booked"', 'data-testid="crm-influencer-import"', 'data-testid="crm-value-score"', 'data-testid="crm-cost-per-1k"', 'Simulate a budget']) {
      expect(body).toContain(text);
    }
    expect(body).toContain('>?</span>');
  });

  it('an influencer shows the fields, the prepared email with its copy and sent buttons, and the events', () => {
    const selected = { influencer: creators[0], events: [{ id: 'e', influencerId: 'i1', kind: InfluencerEventKind.Reply, body: 'Rate is 120', at: '2026-12-12T10:00:00Z' }] };
    const body = html(InfluencerDetail, { unavailable: false, selected, templates: [template] }, { ok: true, email: { subject: 'A podcast ad for Ana', body: 'Hi Ana' } });

    for (const text of ['data-testid="crm-influencer-fields"', 'Prepare email', 'data-testid="crm-prepared"', 'Copy', 'Mark as sent', 'Rate is 120', 'Ask price']) {
      expect(body).toContain(text);
    }
  });

  it('templates shows the editor with the preview filled from a sample and offers the starting set when empty', () => {
    const filled = html(Templates, { unavailable: false, templates: [template], influencers: creators });

    expect(filled).toContain('A video for Alex');
    expect(filled).not.toContain('Add the 3 starting templates');
    expect(html(Templates, { unavailable: false, templates: [], influencers: [] })).toContain('Add the 3 starting templates');
  });

  it('the influencer pages say the database update is missing when the tables are not there', () => {
    expect(html(Influencers, { unavailable: true })).toContain('data-testid="crm-unavailable"');
    expect(html(Templates, { unavailable: true })).toContain('data-testid="crm-unavailable"');
  });

  it('the simulator shows the budget, the picks with their pins, the totals and the assumptions used', () => {
    const placement = { id: 'i1', name: 'Ana Pod', platform: Platform.Podcast, costEur: 120, reach: 4000, clicks: 40, signups: { low: 0.8, mid: 1.6, high: 2.4 }, pinned: null };
    const result = { candidates: [placement], chosen: [placement], left: 30, totals: { cost: 120, reach: 4000, clicks: 40, signups: placement.signups } };

    const body = html(Simulate, { unavailable: false, options: { budget: 150, includeEstimated: false, pins: {} }, result });

    for (const text of ['data-testid="crm-simulator"', 'value="150"', 'Include estimated prices', '€30 left', 'Ana Pod', 'name="in"', 'name="out"', 'data-testid="crm-assumptions"', 'Visit to signup', '1.6 (0.8 to 2.4)']) {
      expect(body).toContain(text);
    }
  });
});
