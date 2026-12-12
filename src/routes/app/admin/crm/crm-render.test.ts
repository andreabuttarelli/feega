import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import { Stage } from '$lib/crm/stages';
import { EventKind } from '$lib/crm/types';
import { contact, event } from '$lib/crm/fixtures';
import { funnelOf } from '$lib/crm/funnel';

const url = vi.hoisted(() => ({ value: new URL('http://localhost/app/admin/crm/contacts') }));

vi.mock('$app/stores', () => ({ page: { subscribe: (run: (value: unknown) => void) => (run({ url: url.value }), () => {}) } }));
vi.mock('$app/forms', () => ({ enhance: () => ({ destroy() {} }) }));

const { default: Today } = await import('./+page.svelte');
const { default: Contacts } = await import('./contacts/+page.svelte');
const { default: Detail } = await import('./contacts/[id]/+page.svelte');
const { default: Pipeline } = await import('./pipeline/+page.svelte');
const { default: Import } = await import('./import/+page.svelte');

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
});
