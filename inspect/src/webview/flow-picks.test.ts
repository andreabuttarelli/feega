import { describe, expect, it, vi } from 'vitest';
import type { Pick } from '../messages';
import { Company, PickMode, askViewOf, isElement, picksAfter, picksWith, pointInCard, screenRect, slotOf, staleAgainst, worldRect, withinView } from './flow-picks';
import { flowPicks } from './flow-picks.svelte';
import { Size } from './sizes';

const pickAt = (line: number, rect = { x: 10, y: 20, width: 100, height: 40 }, file = 'src/routes/+page.svelte') =>
  ({ source: { file, line, col: 3 }, component: null, tag: 'h1', rect, styles: {}, classes: 'title', rem: 16, viewport: 1280, ownText: true, inlineText: true, elements: 1, instances: 1, instanceIndex: 0, ancestors: [], name: 'h1' }) as unknown as Pick;

describe('point in a card', () => {
  it('maps a screen click to card pixels at the canvas zoom', () => {
    expect(pointInCard({ x: 300, y: 250 }, { left: 100, top: 50, width: 640 }, 1280)).toEqual({ x: 400, y: 400 });
  });
});

describe('what counts as an element', () => {
  it('is a tagged element of a source file', () => {
    expect(isElement(pickAt(5))).toBe(true);
  });

  it('is not the bare page, nothing or the document', () => {
    expect(isElement(pickAt(0, undefined, '(page)'))).toBe(false);
    expect(isElement(pickAt(0, undefined, '(html)'))).toBe(false);
    expect(isElement(null)).toBe(false);
  });
});

describe('card and screen boxes', () => {
  it('puts an element rect on the canvas at the card position', () => {
    expect(worldRect({ x: 500, y: 300 }, { x: 10, y: 20, width: 100, height: 40 })).toEqual({ x: 510, y: 320, width: 100, height: 40 });
  });

  it('puts a canvas rect on screen at the pan and zoom', () => {
    expect(screenRect({ x: 510, y: 320, width: 100, height: 40 }, { scale: 0.5, x: 20, y: 30 })).toEqual({ x: 275, y: 190, width: 50, height: 20 });
  });
});

describe('a card in view', () => {
  const view = { scale: 1, x: 0, y: 0 };
  const port = { w: 800, h: 600 };

  it('is in view when it fits in the canvas', () => {
    expect(withinView({ x: 100, y: 100, width: 300, height: 200 }, view, port)).toBe(true);
  });

  it('is out of view when the canvas shrank under it', () => {
    expect(withinView({ x: 700, y: 100, width: 300, height: 200 }, view, port)).toBe(false);
  });

  it('is out of view when it is panned away', () => {
    expect(withinView({ x: 100, y: 100, width: 300, height: 200 }, { scale: 1, x: -500, y: 0 }, port)).toBe(false);
  });
});

describe('the selection ladder', () => {
  const heading = { card: '/::desktop', pick: pickAt(5) };
  const link = { card: '/::desktop', pick: pickAt(9) };
  const other = { card: '/about::desktop', pick: pickAt(5) };

  it('replaces the selection on a plain click', () => {
    expect(picksAfter([heading], link, PickMode.Replace)).toEqual([link]);
  });

  it('adds with shift and takes it back off with shift', () => {
    expect(picksAfter([heading], link, PickMode.Toggle)).toEqual([heading, link]);
    expect(picksAfter([heading, link], link, PickMode.Toggle)).toEqual([heading]);
  });

  it('keeps an element already selected when adding', () => {
    expect(picksAfter([heading, link], link, PickMode.Add)).toEqual([heading, link]);
  });

  it('starts over when the element is on another card', () => {
    expect(picksAfter([heading], other, PickMode.Toggle)).toEqual([other]);
  });
});

describe('what the agent is told', () => {
  it('names the file and line, the route and the card size', () => {
    const text = askViewOf([pickAt(5)], { route: '/pricing', width: 390, size: Size.Phone });

    expect(text).toContain('source: src/routes/+page.svelte:5:3');
    expect(text).toContain('page: /pricing');
    expect(text).toContain('preview: 390px');
    expect(text).toContain('breakpoint: Phone');
  });
});

describe('picking in a card', () => {
  const setup = (found: Pick | null) => {
    const at = vi.fn(async () => found);
    const follow = vi.fn();

    const find = vi.fn(async () => found);

    return { at, find, follow, picks: flowPicks({ at, find, follow }) };
  };

  it('selects the element under the point and follows it', async () => {
    const { at, follow, picks } = setup(pickAt(5));

    expect(await picks.choose('/::desktop', { x: 40, y: 30 }, PickMode.Replace)).toBe(true);
    expect(at).toHaveBeenCalledWith('/::desktop', { x: 40, y: 30 });
    expect(picks.list.map((one) => one.pick.source.line)).toEqual([5]);
    expect(follow).toHaveBeenCalledWith('/::desktop', slotOf(pickAt(5)), pickAt(5).source, 0);
  });

  it('selects the html of a card by its name', async () => {
    const { find, follow, picks } = setup(pickAt(0, undefined, '(html)'));

    expect(await picks.chooseRoot('/::desktop')).toBe(true);
    expect(find).toHaveBeenCalledWith('/::desktop', 'html');
    expect(picks.list.map((one) => one.card)).toEqual(['/::desktop']);
    expect(follow).toHaveBeenCalledTimes(1);
  });

  it('selects nothing on the empty page', async () => {
    const { follow, picks } = setup(pickAt(0, undefined, '(page)'));

    expect(await picks.choose('/::desktop', { x: 1, y: 1 }, PickMode.Replace)).toBe(false);
    expect(picks.list).toEqual([]);
    expect(follow).not.toHaveBeenCalled();
  });

  it('moves the outline when the page moves the element', async () => {
    const { picks } = setup(pickAt(5));
    await picks.choose('/::desktop', { x: 40, y: 30 }, PickMode.Replace);

    picks.moved('/::desktop', slotOf(pickAt(5)), { x: 10, y: 80, width: 100, height: 40 });

    expect(picks.list[0].pick.rect.y).toBe(80);
  });

  it('drops an element the page removed', async () => {
    const { picks } = setup(pickAt(5));
    await picks.choose('/::desktop', { x: 40, y: 30 }, PickMode.Replace);

    picks.moved('/::desktop', slotOf(pickAt(5)), null);

    expect(picks.list).toEqual([]);
  });

  it('stops following what it clears', async () => {
    const { follow, picks } = setup(pickAt(5));
    await picks.choose('/::desktop', { x: 40, y: 30 }, PickMode.Replace);

    expect(picks.clear()).toBe(true);
    expect(follow).toHaveBeenLastCalledWith('/::desktop', slotOf(pickAt(5)), null, 0);
    expect(picks.clear()).toBe(false);
  });
});

describe('a pick the canvas holds', () => {
  const withFill = (fill: string) => ({ ...pickAt(5), styles: { 'background-color': fill } }) as unknown as Pick;

  it('is stale when the same element was read again with other styles', () => {
    expect(staleAgainst(withFill('rgba(0, 0, 0, 0)'), withFill('rgb(217, 217, 217)'))).toBe(true);
  });

  it('is current when nothing about it changed', () => {
    expect(staleAgainst(withFill('red'), withFill('red'))).toBe(false);
  });

  it('is stale when another element is picked', () => {
    expect(staleAgainst(pickAt(5), pickAt(9))).toBe(true);
  });

  it('is stale when nothing is held', () => {
    expect(staleAgainst(undefined, pickAt(5))).toBe(true);
  });
});

describe('the panel says which element it shows', () => {
  const card = '/::desktop';
  const title = { card, pick: pickAt(5) };
  const lead = { card, pick: pickAt(9) };
  const repainted = { card, pick: { ...pickAt(9), styles: { color: 'red' } } as unknown as Pick };

  it('keeps both elements when the panel shows the one just added', () => {
    expect(picksWith([title, lead], lead, Company.Others)).toBeNull();
  });

  it('refreshes the shown element in place among the others', () => {
    expect(picksWith([title, lead], repainted, Company.Others)).toEqual([title, repainted]);
  });

  it('leaves one element when the panel keeps only that', () => {
    expect(picksWith([title, lead], lead, Company.Alone)).toEqual([lead]);
  });

  it('follows the panel to an element the canvas does not hold', () => {
    expect(picksWith([title], lead, Company.Alone)).toEqual([lead]);
    expect(picksWith([], lead, Company.Alone)).toEqual([lead]);
  });

  it('changes nothing when the panel repeats the one element held', () => {
    expect(picksWith([lead], lead, Company.Alone)).toBeNull();
  });
});
