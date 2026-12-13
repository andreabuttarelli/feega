import { describe, expect, it } from 'vitest';
import { ReviewStatus, type ReviewNote } from '../personas/reviews';
import { HubSection, Tone, fieldsOnPage, hubRows, type HubFacts } from './page-hub';
import { Severity } from './swarm-scenario';

const note = (patch: Partial<ReviewNote>): ReviewNote => ({ id: 'n', route: '/pricing', persona: 'mia', text: 'x', severity: Severity.Friction, status: ReviewStatus.Open, at: 0, ...patch });

const facts = (patch: Partial<HubFacts> = {}): HubFacts => ({
  route: '/pricing',
  pages: [
    { route: '/', dynamic: false, links: ['/pricing'] },
    { route: '/pricing', dynamic: false, file: 'src/routes/pricing/+page.svelte', links: ['/signup', '/'], states: [{} as never] },
    { route: '/blog', dynamic: false, links: ['/pricing'] }
  ],
  notes: [],
  findings: 0,
  issues: { errors: 0, total: 0, checked: false },
  fields: [],
  changes: [],
  ...patch
});

const of = (section: HubSection, patch?: Partial<HubFacts>) => hubRows(facts(patch)).find((row) => row.section === section)!;

describe('hubRows', () => {
  it('counts incoming, outgoing links and states', () => {
    expect(of(HubSection.Flow).summary).toBe('2 in · 2 out · 1 state');
  });

  it('is quiet and empty for an unlinked page', () => {
    expect(of(HubSection.Flow, { route: '/lonely' })).toMatchObject({ summary: 'Not linked yet', empty: true });
  });

  it('ignores resolved and other-page persona notes', () => {
    const notes = [note({ status: ReviewStatus.Resolved }), note({ route: '/' })];
    expect(of(HubSection.Personas, { notes }).empty).toBe(true);
  });

  it('raises the tone on a blocker', () => {
    const notes = [note({}), note({ id: 'b', severity: Severity.Blocker })];
    expect(of(HubSection.Personas, { notes })).toMatchObject({ summary: '2 notes · 1 blocker', tone: Tone.Alert });
  });

  it('adds audit findings to site problems', () => {
    expect(of(HubSection.Checks, { findings: 2, issues: { errors: 1, total: 3, checked: true } })).toMatchObject({ summary: '5 to fix · 1 error', tone: Tone.Alert });
  });

  it('reports a checked page without problems as clear', () => {
    expect(of(HubSection.Checks, { issues: { errors: 0, total: 0, checked: true } }).summary).toBe('All clear');
  });

  it('counts empty content fields', () => {
    const fields = [{ at: 'a', value: 'x' }, { at: 'b', value: ' ' }];
    expect(of(HubSection.Content, { fields }).summary).toBe('2 fields · 1 empty');
  });

  it('counts only changes touching the page file', () => {
    const changes = [{ files: ['src/routes/pricing/+page.svelte'] }, { files: ['src/app.css'] }];
    expect(of(HubSection.Changes, { changes }).summary).toBe('1 uncommitted');
  });
});

describe('fieldsOnPage', () => {
  it('keeps the fields whose file is the page file', () => {
    const fields = [{ at: 'src/a.svelte:3:1', value: '' }, { at: 'src/b.svelte:9:2', value: '' }];
    expect(fieldsOnPage(fields, 'src/a.svelte')).toEqual([fields[0]]);
  });
});
