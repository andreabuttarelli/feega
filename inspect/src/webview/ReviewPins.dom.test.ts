import { avatarOf } from '@feega/cms-ui/pixel-avatar';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { pinsOnRoute } from '../personas/review-pins';
import { ReviewStatus, type ReviewNote } from '../personas/reviews';
import { Severity } from './swarm-scenario';
import ReviewPins from './ReviewPins.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const note = (over: Partial<ReviewNote> = {}): ReviewNote => ({ id: 'a', route: '/', persona: 'mia', source: 'src/p.svelte:4', text: 'Hero too busy', severity: Severity.Friction, status: ReviewStatus.Open, at: 1, ...over });

function show(notes: ReviewNote[], rects: Record<string, { x: number; y: number; width: number; height: number } | null>, acts: string[] = []) {
  mounted = mount(ReviewPins, { target: document.body, props: { pins: pinsOnRoute(notes, '/'), rects, notes, folk: { mia: { name: "Mia", seed: "mia" } }, scale: 0.5, onfix: () => acts.push('fix'), onreview: () => acts.push('review'), onresolve: () => acts.push('resolve') } });
  flushSync();
}

const one = (testid: string) => document.querySelector(`[data-testid="${testid}"]`) as HTMLElement;

const pixelsOf = (seed: string) => {
  const { cells, color } = avatarOf(seed);

  return `${color}:${cells.flat().filter(Boolean).length}`;
};

const pixelsDrawn = (svg: Element | null) => {
  const rects = [...(svg?.querySelectorAll('rect') ?? [])];

  return `${rects[0]?.getAttribute('fill')}:${rects.length}`;
};

describe('review pins on the page', () => {
  it('pins the pixel avatar of the persona at the element', () => {
    show([note()], { a: { x: 100, y: 40, width: 50, height: 20 } });

    expect(pixelsDrawn(one('review-pin').querySelector('[data-testid=pixel-avatar]'))).toBe(pixelsOf('mia'));
    expect(one('review-pin').style.left).toBe('40px');
    expect(one('review-pin').style.top).toBe('10px');
  });

  it('shows nothing until the element has a rect', () => {
    show([note()], { a: null });

    expect(one('review-pin')).toBeNull();
  });

  it('opens the note on click with fix and resolve', () => {
    const acts: string[] = [];
    show([note()], { a: { x: 0, y: 0, width: 1, height: 1 } }, acts);

    (one('review-pin').querySelector('button') as HTMLElement).click();
    flushSync();
    one('review-fix').click();
    one('review-resolve').click();
    flushSync();

    expect(one('review-card')).toBeNull();
    expect(acts).toEqual(['fix', 'resolve']);
  });

  it('marks a note that may be fixed and offers the re-review', () => {
    const acts: string[] = [];
    show([note({ status: ReviewStatus.MaybeFixed })], { a: { x: 0, y: 0, width: 1, height: 1 } }, acts);

    (one('review-pin').querySelector('button') as HTMLElement).click();
    flushSync();
    one('review-rereview').click();

    expect(one('review-pin').dataset.status).toBe('maybe-fixed');
    expect(acts).toEqual(['review']);
  });

  it('does not offer a re-review on an open note', () => {
    show([note()], { a: { x: 0, y: 0, width: 1, height: 1 } });

    (one('review-pin').querySelector('button') as HTMLElement).click();
    flushSync();

    expect(one('review-rereview')).toBeNull();
  });
});
