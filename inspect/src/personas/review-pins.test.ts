import { describe, expect, it } from 'vitest';
import { Severity } from '../webview/swarm-scenario';
import { ReviewStatus, type ReviewNote } from './reviews';
import { pinSlotOf, pinsOnRoute, reviewIdOf } from './review-pins';

const note = (id: string, over: Partial<ReviewNote> = {}): ReviewNote => ({ id, route: '/pricing', persona: 'mia', source: 'src/p.svelte:4', text: 't', severity: Severity.Friction, status: ReviewStatus.Open, at: 1, ...over });

describe('review pins', () => {
  it('pins the unresolved notes of the page that have a source', () => {
    const pins = pinsOnRoute([note('a'), note('b', { route: '/about' }), note('c', { source: undefined }), note('d', { status: ReviewStatus.Resolved }), note('e', { status: ReviewStatus.MaybeFixed })], '/pricing');

    expect(pins.map((p) => [p.id, p.maybeFixed])).toEqual([['a', false], ['e', true]]);
  });

  it('reads the source with or without a column', () => {
    const [bare, exact] = pinsOnRoute([note('a'), note('b', { source: 'src/p.svelte:4:9' })], '/pricing');

    expect(bare.source).toEqual({ file: 'src/p.svelte', line: 4, col: 0 });
    expect(exact.source).toEqual({ file: 'src/p.svelte', line: 4, col: 9 });
  });

  it('stacks pins on the same element', () => {
    expect(pinsOnRoute([note('a'), note('b')], '/pricing').map((p) => p.stack)).toEqual([0, 1]);
  });

  it('names its tracking slot and reads the id back', () => {
    expect(reviewIdOf(pinSlotOf('a'))).toBe('a');
    expect(reviewIdOf('comment:a')).toBeNull();
  });
});
