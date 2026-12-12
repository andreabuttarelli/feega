import { describe, expect, it } from 'vitest';
import { Stage } from './stages';
import { EventKind } from './types';
import { parseContactForm, parseEventForm, parseFilters, parseStageForm } from './parse';

const form = (entries: Record<string, string>) => new URLSearchParams(entries);

describe('parseContactForm', () => {
  it('reads every field, trimming and turning blanks into null', () => {
    const parsed = parseContactForm(form({ name: ' Marta ', company: 'Studio', role: '', email: 'marta@studio.test', tags: 'agency, it ,', score: '4', next_action: 'Follow up', next_action_at: '2026-12-15', notes: 'met online' }));

    expect(parsed).toEqual({
      ok: true,
      draft: { name: 'Marta', company: 'Studio', role: null, email: 'marta@studio.test', website: null, sourceUrl: null, profileUrl: null, country: null, tags: ['agency', 'it'], nextAction: 'Follow up', nextActionAt: '2026-12-15', score: 4, notes: 'met online' }
    });
  });

  it('refuses a missing name, a bad email, a bad date and a score outside 1 to 5', () => {
    expect(parseContactForm(form({ name: '' }))).toMatchObject({ ok: false, error: 'Name is required.' });
    expect(parseContactForm(form({ name: 'A', email: 'nope' }))).toMatchObject({ ok: false, error: 'Email is not valid.' });
    expect(parseContactForm(form({ name: 'A', next_action_at: '15/12' }))).toMatchObject({ ok: false, error: 'Date must be YYYY-MM-DD.' });
    expect(parseContactForm(form({ name: 'A', score: '6' }))).toMatchObject({ ok: false, error: 'Score is 1 to 5.' });
  });
});

describe('parseEventForm', () => {
  it('accepts the loggable kinds and keeps the body', () => {
    expect(parseEventForm(form({ kind: 'reply', body: ' said yes ' }))).toEqual({ ok: true, kind: EventKind.Reply, body: 'said yes' });
  });

  it('never lets a stage change be logged by hand', () => {
    expect(parseEventForm(form({ kind: 'stage_change' }))).toMatchObject({ ok: false });
    expect(parseEventForm(form({ kind: 'nope' }))).toMatchObject({ ok: false });
  });
});

describe('parseStageForm', () => {
  it('accepts a stage and refuses anything else', () => {
    expect(parseStageForm(form({ stage: 'trial' }))).toEqual({ ok: true, stage: Stage.Trial });
    expect(parseStageForm(form({ stage: 'won' }))).toMatchObject({ ok: false });
  });
});

describe('parseFilters', () => {
  it('reads stage, tag, score and search from the url, ignoring bad values', () => {
    expect(parseFilters(new URLSearchParams('stage=replied&tag=agency&score=3&q=%20nove%20'))).toEqual({ stage: Stage.Replied, tag: 'agency', minScore: 3, search: 'nove' });
    expect(parseFilters(new URLSearchParams('stage=zzz&score=9'))).toEqual({});
  });
});
