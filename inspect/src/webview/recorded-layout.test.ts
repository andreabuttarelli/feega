import { describe, expect, it } from 'vitest';
import { StepKind, type Flow, type LoadedFlow } from '../host/flow-record';
import { Fault, FlowMark, StepStatus, resultsOf } from './flow-status';
import { PHONE_CARD_W, RECORDED_CARD, RECORDED_GAP, RECORDED_ROW_GAP, layoutRecorded, recordedArrows, FRAME_GAP } from './recorded-layout';

const step = (n: number, rect: Flow['steps'][number]['rect'] = { x: 100, y: 50, w: 200, h: 40 }) => ({ url: `/s${n}`, kind: StepKind.Click, label: `Click 'Step ${n}'`, src: null, rect, image: `f/0${n}.webp` });
const flow = (slug: string, count = 3): LoadedFlow => ({ flow: { name: slug, slug, start: '/', viewport: { w: 1280, h: 800 }, steps: Array.from({ length: count }, (_, i) => step(i + 1, i === count - 1 ? null : undefined)) }, images: { 'f/01.webp': 'data:a' } });
const ORIGIN = { x: 0, y: 5000 };

describe('layoutRecorded', () => {
  it('puts the snapshots of a flow in a row, left to right, numbered from one', () => {
    const { cards } = layoutRecorded([flow('a')], ORIGIN, {}, {});

    expect(cards.map((c) => [c.step, c.x, c.y])).toEqual([[1, 0, 5000 + RECORDED_ROW_GAP / 2], [2, RECORDED_CARD.w + RECORDED_GAP, 5000 + RECORDED_ROW_GAP / 2], [3, 2 * (RECORDED_CARD.w + RECORDED_GAP), 5000 + RECORDED_ROW_GAP / 2]]);
    expect(cards[0].label).toBe("Click 'Step 1'");
    expect(cards[0].image).toBe('data:a');
    expect(cards[1].image).toBeNull();
  });

  it('gives a phone snapshot the proportions of its viewport', () => {
    const tall = flow('a');
    tall.flow.viewport = { w: 400, h: 800 };
    const [card] = layoutRecorded([tall], ORIGIN, {}, {}).cards;

    expect([card.width, card.height]).toEqual([PHONE_CARD_W, PHONE_CARD_W * 2]);
  });

  it('gives a desktop snapshot a wide 16:10 card whatever the viewport recorded', () => {
    const square = flow('a');
    square.flow.viewport = { w: 916, h: 932 };
    const [card] = layoutRecorded([square], ORIGIN, {}, {}).cards;

    expect([card.width, card.height]).toEqual([RECORDED_CARD.w, RECORDED_CARD.h]);
  });

  it('keeps an element rect on the cropped picture of a taller viewport', () => {
    const square = flow('a');
    square.flow.viewport = { w: 800, h: 800 };
    const [first] = recordedArrows(layoutRecorded([square], ORIGIN, {}, {}).cards);
    const scale = RECORDED_CARD.w / 800;

    expect(first.source).toEqual({ x: 100 * scale, y: 5000 + RECORDED_ROW_GAP / 2 + 50 * scale, w: 200 * scale, h: 40 * scale });
  });

  it('stacks flows in rows, in order', () => {
    const { cards, rows } = layoutRecorded([flow('a'), flow('b')], ORIGIN, {}, {});

    expect(rows.map((r) => r.slug)).toEqual(['a', 'b']);
    expect(rows[1].y).toBeGreaterThan(rows[0].y);
    expect(cards.find((c) => c.flow === 'b')!.y).toBeGreaterThan(cards.find((c) => c.flow === 'a')!.y);
  });

  it('gives each step the result of its replay, and each row the mark of its flow', () => {
    const results = resultsOf(flow('a').flow, { index: 1, fault: Fault.NotFound });
    const { cards, rows } = layoutRecorded([flow('a')], ORIGIN, results, { a: FlowMark.Broken });

    expect(cards.map((c) => c.status)).toEqual([StepStatus.Passed, StepStatus.Broken, StepStatus.NotRun]);
    expect(cards.map((c) => c.reason)).toEqual([null, 'Element not found', null]);
    expect(rows[0].mark).toBe(FlowMark.Broken);
  });

  it('leaves a step never replayed as not run', () => {
    const { cards, rows } = layoutRecorded([flow('a')], ORIGIN, {}, {});

    expect(cards.map((c) => c.status)).toEqual([StepStatus.NotRun, StepStatus.NotRun, StepStatus.NotRun]);
    expect(rows[0].mark).toBe(FlowMark.None);
  });

  it('has bounds around everything, and none when there is nothing', () => {
    expect(layoutRecorded([], ORIGIN, {}, {}).bounds).toBeNull();
    const { bounds } = layoutRecorded([flow('a')], ORIGIN, {}, {});

    expect(bounds!.x).toBe(0);
    expect(bounds!.width).toBe(3 * RECORDED_CARD.w + 2 * RECORDED_GAP);
  });
});

describe('recordedArrows across origins', () => {
  const journey = (urls: string[]): LoadedFlow => ({ flow: { name: 'j', slug: 'j', start: urls[0], viewport: { w: 1280, h: 800 }, steps: urls.map((url, i) => ({ ...step(i + 1), url })) }, images: {} });

  it('draws a dashed arrow where the journey changes origin and a plain one where it does not', () => {
    const { cards } = layoutRecorded([journey(['/', '/signup', '/@localhost-4001/welcome'])], ORIGIN, {}, {});

    const [within, across] = recordedArrows(cards);

    expect(within.cross).toBeUndefined();
    expect(across.cross).toBe(true);
  });
});

describe('recordedArrows', () => {
  it('runs from the acted element to the next snapshot', () => {
    const { cards } = layoutRecorded([flow('a')], ORIGIN, {}, {});
    const [first] = recordedArrows(cards);
    const scale = RECORDED_CARD.w / 1280;

    expect(first.source).toEqual({ x: 100 * scale, y: cards[0].y + 50 * scale, w: 200 * scale, h: 40 * scale });
    expect(first.to).toEqual({ x: cards[1].x - FRAME_GAP, y: cards[1].y + RECORDED_CARD.h / 2 });
    expect(first.from.x).toBe(cards[0].x + cards[0].width + FRAME_GAP);
    expect(first.from.y).toBeCloseTo(cards[0].y + (50 + 20) * scale);
    expect(first.target).toBe('a#1');
  });

  it('draws one arrow less than there are snapshots, and none for a step with no element', () => {
    const { cards } = layoutRecorded([flow('a', 2)], ORIGIN, {}, {});
    const noRect = cards.map((c) => ({ ...c, rect: null }));

    expect(recordedArrows(cards)).toHaveLength(1);
    expect(recordedArrows(noRect)[0].source).toBeNull();
  });

  it('does not join the last snapshot of one flow to the first of the next', () => {
    const { cards } = layoutRecorded([flow('a', 2), flow('b', 2)], ORIGIN, {}, {});

    expect(recordedArrows(cards).map((a) => a.key)).toEqual(['a#0>a#1', 'b#0>b#1']);
  });
});

describe('layoutRecorded and login pages', () => {
  it('marks a card whose page is a login page', () => {
    const f = flow('a');
    f.flow.steps[1].url = '/it/login';

    expect(layoutRecorded([f], ORIGIN, {}, {}).cards.map((c) => c.login)).toEqual([false, true, false]);
  });

  it('marks the card of a step that reached a login page instead of its own', () => {
    const f = flow('a');
    const results = resultsOf(f.flow, { index: 1, fault: Fault.WrongRoute, expected: '/s2', got: '/login' });

    expect(layoutRecorded([f], ORIGIN, results, {}).cards.map((c) => c.login)).toEqual([false, true, false]);
  });
});
