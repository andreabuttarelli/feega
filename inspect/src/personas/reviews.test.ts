import { describe, expect, it } from 'vitest';
import { Severity } from '../webview/swarm-scenario';
import { ReviewStatus, addNote, markMaybeFixed, parseReviews, reviewPrompt, serializeReviews, setStatus, type ReviewNote } from './reviews';

const draft = { route: '/pricing', persona: 'mia', device: 'phone', selector: 'h1', source: 'src/routes/pricing/+page.svelte:12', text: 'Price is hidden', severity: Severity.Friction };

describe('review notes', () => {
  it('adds an open note with an id and the time', () => {
    const notes = addNote([], draft, 'n1', 100);

    expect(notes).toEqual([{ ...draft, id: 'n1', status: ReviewStatus.Open, at: 100 }]);
  });

  it('reads back what it wrote and drops what is not a note', () => {
    const notes = addNote([], draft, 'n1', 100);

    expect(parseReviews(serializeReviews(notes))).toEqual(notes);
    expect(parseReviews('nope')).toEqual([]);
    expect(parseReviews(JSON.stringify([{ id: 1 }, ...notes]))).toEqual(notes);
  });

  it('marks open notes of an edited file as maybe fixed, and leaves the rest', () => {
    const notes: ReviewNote[] = [...addNote([], draft, 'a', 1), ...addNote([], { ...draft, source: 'src/other.svelte:3' }, 'b', 2)];

    const next = markMaybeFixed(notes, 'src/routes/pricing/+page.svelte', 50);

    expect(next.map((n) => n.status)).toEqual([ReviewStatus.MaybeFixed, ReviewStatus.Open]);
    expect(next[0].fixedAt).toBe(50);
  });

  it('marks a note without a source when its page file is edited', () => {
    const notes = addNote([], { ...draft, source: undefined }, 'a', 1);

    expect(markMaybeFixed(notes, 'src/routes/pricing/+page.svelte', 5, ['/pricing'])[0].status).toBe(ReviewStatus.MaybeFixed);
    expect(markMaybeFixed(notes, 'src/routes/pricing/+page.svelte', 5, ['/about'])[0].status).toBe(ReviewStatus.Open);
  });

  it('does not touch a resolved note', () => {
    const notes = setStatus(addNote([], draft, 'a', 1), 'a', ReviewStatus.Resolved);

    expect(markMaybeFixed(notes, draft.source.split(':')[0], 9)[0].status).toBe(ReviewStatus.Resolved);
  });

  it('sets the status of one note', () => {
    const notes = [...addNote([], draft, 'a', 1), ...addNote([], draft, 'b', 2)];

    expect(setStatus(notes, 'b', ReviewStatus.Resolved).map((n) => n.status)).toEqual([ReviewStatus.Open, ReviewStatus.Resolved]);
  });

  it('writes the prompt that re-reviews a page as the same persona', () => {
    const notes = addNote([], draft, 'a', 1);
    const prompt = reviewPrompt('/pricing', 'mia', 'phone', markMaybeFixed(notes, 'src/routes/pricing/+page.svelte', 5));

    expect(prompt).toContain('feega_review_screen');
    expect(prompt).toContain('/pricing');
    expect(prompt).toContain('mia');
    expect(prompt).toContain('Price is hidden');
    expect(prompt).toContain('a');
  });
});
