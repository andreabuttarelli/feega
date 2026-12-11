import { describe, expect, it } from 'vitest';
import type { CloudComment } from '../host/cloud-api';
import { threadsOf } from './comments';
import { elementUnder, pageRectOf, pinAt, pinsOnCard, selectorOfTarget, snapDraftOf, sourceOfText, targetLines, targetOfSelector, type SnapTarget } from './snapshot-comments';

const target: SnapTarget = { card: 'flow:onboarding#1', label: "Type in 'Company'", url: '/signup', rect: { x: 64, y: 467, w: 560, h: 60 } };

const comment = (id: string, selector: string, over: Partial<CloudComment> = {}): CloudComment => ({ id, sessionId: 's', authorId: 'u', authorName: 'Ada', body: 'Too small', selector, sourceFile: 'a.svelte', sourceLine: 3, sourceCol: 5, parentId: null, createdAt: `2026-01-01T00:00:0${id}Z`, resolvedAt: null, resolvedBy: null, ...over });

describe('selectorOfTarget', () => {
  it('survives the round trip through a comment', () => {
    expect(targetOfSelector(selectorOfTarget(target))).toEqual(target);
  });

  it('is not mistaken for an element selector', () => {
    expect(targetOfSelector('.title > a')).toBeNull();
    expect(targetOfSelector('page /about')).toBeNull();
  });
});

describe('pageRectOf', () => {
  it('turns a drag on the card into a rectangle in page pixels', () => {
    expect(pageRectOf({ x: 100, y: 50 }, { x: 40, y: 150 }, 0.5, { w: 1600, h: 900 })).toEqual({ x: 80, y: 100, w: 120, h: 200 });
  });

  it('keeps the rectangle inside the page', () => {
    expect(pageRectOf({ x: -50, y: -50 }, { x: 5000, y: 5000 }, 1, { w: 1600, h: 900 })).toEqual({ x: 0, y: 0, w: 1600, h: 900 });
  });

  it('makes a point of a click that hardly moved', () => {
    expect(pageRectOf({ x: 100, y: 100 }, { x: 102, y: 101 }, 0.5, { w: 1600, h: 900 })).toEqual({ x: 200, y: 200, w: 0, h: 0 });
  });
});

describe('elementUnder', () => {
  const anchors = [
    { src: 'page.svelte:1:1', tag: 'main', x: 0, y: 0, w: 1600, h: 900 },
    { src: 'form.svelte:4:3', tag: 'input', x: 64, y: 467, w: 560, h: 60 }
  ];

  it('finds the smallest element around the centre of the rectangle', () => {
    expect(elementUnder({ x: 100, y: 470, w: 100, h: 20 }, anchors)).toBe('form.svelte:4:3');
  });

  it('falls back to the outer element when nothing smaller is there', () => {
    expect(elementUnder({ x: 900, y: 100, w: 10, h: 10 }, anchors)).toBe('page.svelte:1:1');
  });

  it('knows nothing without anchors', () => {
    expect(elementUnder(target.rect, [])).toBeNull();
  });
});

describe('sourceOfText', () => {
  it('reads file, line and column', () => {
    expect(sourceOfText('src/routes/a b/+page.svelte:12:7')).toEqual({ file: 'src/routes/a b/+page.svelte', line: 12, col: 7 });
  });

  it('rejects text that is not a source', () => {
    expect(sourceOfText('nope')).toBeNull();
  });
});

describe('snapDraftOf', () => {
  it('carries the target in the selector and the element found as the source', () => {
    const draft = snapDraftOf('  Make it bigger ', target, { file: 'form.svelte', line: 4, col: 3 }, '.feega/flows/onboarding.json');

    expect(draft).toMatchObject({ body: 'Make it bigger', sourceFile: 'form.svelte', sourceLine: 4, sourceCol: 3 });
    expect(targetOfSelector(draft!.selector)).toEqual(target);
  });

  it('points at the fallback file when no element was found', () => {
    expect(snapDraftOf('x', target, null, '.feega/flows/onboarding.json')).toMatchObject({ sourceFile: '.feega/flows/onboarding.json', sourceLine: 1, sourceCol: 1 });
  });

  it('says nothing for an empty comment', () => {
    expect(snapDraftOf('   ', target, null, 'f')).toBeNull();
  });
});

describe('pinsOnCard', () => {
  it('numbers the open threads like the list does and keeps the ones on this card', () => {
    const threads = threadsOf([comment('1', '.title'), comment('2', selectorOfTarget(target)), comment('3', selectorOfTarget({ ...target, card: 'other' }))], false);

    expect(pinsOnCard(threads, 'flow:onboarding#1')).toEqual([{ id: '2', number: 2, rect: target.rect }]);
  });

  it('drops resolved threads', () => {
    const threads = threadsOf([comment('1', selectorOfTarget(target), { resolvedAt: '2026-01-02T00:00:00Z' })], true);

    expect(pinsOnCard(threads, 'flow:onboarding#1')).toEqual([]);
  });
});

describe('pinAt', () => {
  const pins = [
    { id: 'a', number: 1, rect: { x: 0, y: 0, w: 400, h: 400 } },
    { id: 'b', number: 2, rect: { x: 100, y: 100, w: 50, h: 50 } }
  ];

  it('picks the smallest rectangle under the point', () => {
    expect(pinAt(pins, { x: 120, y: 120 })?.id).toBe('b');
  });

  it('finds nothing outside every rectangle', () => {
    expect(pinAt(pins, { x: 900, y: 900 })).toBeNull();
  });
});

describe('targetLines', () => {
  it('names the step, the page and the area for the agent', () => {
    expect(targetLines(target)).toEqual(["snapshot: Type in 'Company' (flow:onboarding#1)", 'page: /signup', 'area: x 64, y 467, 560 × 60 (page pixels)']);
  });

  it('names a point as a point', () => {
    expect(targetLines({ ...target, rect: { x: 5, y: 6, w: 0, h: 0 } }).at(-1)).toBe('area: point at x 5, y 6 (page pixels)');
  });
});
