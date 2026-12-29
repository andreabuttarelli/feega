import { describe, expect, it } from 'vitest';
import { AgentProblemKind, FlowAudience, StepKind, type AgentFinding, type Flow, type LoadedFlow } from '../host/flow-record';
import { Fault, FlowMark, StepStatus, resultsOf } from './flow-status';
import { BROKEN_ROOM, CardDetail, FRAME_GAP, HEADLESS_CARD_HEIGHT, PHONE_CARD_W, RECORDED_CARD, RECORDED_GAP, RECORDED_ROW_GAP, elementArrows, endRings, layoutRecorded, recordedArrows } from './recorded-layout';

const BOX = { x: 100 / 1280, y: 50 / 800, w: 200 / 1280, h: 40 / 800 };
const step = (n: number, box: Flow['steps'][number]['box'] = BOX) => ({ url: `/s${n}`, kind: StepKind.Click, label: `Click 'Step ${n}'`, src: null, box, image: `f/0${n}.webp` });
const flow = (slug: string, count = 3): LoadedFlow => ({ flow: { name: slug, slug, start: '/', viewport: { w: 1280, h: 800 }, steps: Array.from({ length: count }, (_, i) => step(i + 1, i === count - 1 ? null : undefined)) }, images: { 'f/01.webp': 'data:a' } });
const pictured = (one: LoadedFlow): LoadedFlow => ({ ...one, images: Object.fromEntries(one.flow.steps.map((s) => [s.image, 'data:a'])) });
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

  it('rounds a phone card in proportion to its width', () => {
    const tall = flow('a');
    tall.flow.viewport = { w: 400, h: 800 };
    const [card] = layoutRecorded([tall], ORIGIN, {}, {}).cards;

    expect(card.radius).toBeGreaterThanOrEqual(PHONE_CARD_W * 0.06);
    expect(card.radius).toBeLessThanOrEqual(PHONE_CARD_W * 0.08);
  });

  it('leaves the desktop card radius to the stylesheet', () => {
    const [card] = layoutRecorded([flow('a')], ORIGIN, {}, {}).cards;

    expect(card.radius).toBeNull();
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
    square.flow.steps.forEach((one) => (one.box = { x: 100 / 800, y: 50 / 800, w: 200 / 800, h: 40 / 800 }));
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
    expect(first.from.y).toBeCloseTo(cards[0].y + (50 + 20) * scale);
    expect(first.from.x).toBeCloseTo(300 * scale);
    expect(first.target).toBe('a#1');
  });

  it('marks the arrow as anchored on its element, and puts its dot on the element edge', () => {
    const { cards } = layoutRecorded([flow('a')], ORIGIN, {}, {});
    const [first] = recordedArrows(cards);

    expect(first.anchored).toBe(true);
    expect(first.dot).toEqual(first.from);
  });

  it('keeps the card edge anchor, unmarked, for a step with no box', () => {
    const { cards } = layoutRecorded([flow('a', 2)], ORIGIN, {}, {});
    const [first] = recordedArrows(cards.map((c) => ({ ...c, box: null })));

    expect(first.anchored).toBeUndefined();
    expect(first.from).toEqual({ x: cards[0].x + cards[0].width + FRAME_GAP, y: cards[0].y + cards[0].height / 2 });
  });

  it('draws one arrow less than there are snapshots, and none for a step with no element', () => {
    const { cards } = layoutRecorded([flow('a', 2)], ORIGIN, {}, {});
    const noRect = cards.map((c) => ({ ...c, box: null }));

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

describe('recordedArrows from a scroll step', () => {
  const scrolling = (): LoadedFlow => ({ flow: { name: 's', slug: 's', start: '/', viewport: { w: 1280, h: 800 }, steps: [{ ...step(1, null), kind: StepKind.Scroll, scroll: 900, label: "Scroll to 'Go'" }, step(2), { ...step(3, null), kind: StepKind.Navigate }] }, images: {} });

  it('starts in the top area of the card with a scroll mark, not at the card edge', () => {
    const { cards } = layoutRecorded([scrolling()], ORIGIN, {}, {});
    const [first] = recordedArrows(cards);

    expect(first.from.x).toBe(cards[0].x + cards[0].width / 2);
    expect(first.from.y).toBeLessThan(cards[0].y + cards[0].height / 3);
    expect(first.mark).toBeTruthy();
    expect(first.anchored).toBeUndefined();
  });

  it('starts the arrow of the step after it at the element, on the scrolled picture', () => {
    const { cards } = layoutRecorded([scrolling()], ORIGIN, {}, {});
    const arrows = recordedArrows(cards);

    expect(arrows[1].anchored).toBe(true);
    expect(arrows[1].mark).toBeUndefined();
  });
});

describe('recordedArrows routing', () => {
  const at = (key: string, x: number, y: number) => ({ ...layoutRecorded([flow('a')], ORIGIN, {}, {}).cards[0], key, x, y });
  const points = (d: string) => [...d.matchAll(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }));
  const crosses = (d: string, card: { x: number; y: number; width: number; height: number }) => {
    const path = points(d);

    return path.slice(1).some((to, i) => {
      const from = path[i];
      const [x0, x1] = [Math.min(from.x, to.x), Math.max(from.x, to.x)];
      const [y0, y1] = [Math.min(from.y, to.y), Math.max(from.y, to.y)];

      return x0 < card.x + card.width && x1 > card.x && y0 < card.y + card.height && y1 > card.y;
    });
  };

  it('leaves the card toward the next one and curves instead of turning at a right angle', () => {
    const { cards } = layoutRecorded([flow('a')], ORIGIN, {}, {});
    const [first] = recordedArrows(cards);

    expect(first.d).toContain('Q');
    expect(Math.max(...points(first.d).map((p) => p.x))).toBeLessThanOrEqual(cards[1].x);
    expect(points(first.d).some((p) => p.x > cards[0].x + cards[0].width)).toBe(true);
  });

  it('keeps clear of a card that stands in the gap between two snapshots', () => {
    const [a, b] = layoutRecorded([flow('a', 2)], ORIGIN, {}, {}).cards;
    const gap = (b.x - (a.x + a.width));
    const blocker = { ...at('x#0', a.x + a.width + gap / 2 - 50, a.y + 150), width: 100, height: 100 };

    const [first] = recordedArrows([a, b, blocker]);

    expect(crosses(first.d, blocker)).toBe(false);
  });
});

describe('layoutRecorded agent flows and findings', () => {
  const finding = (stepIndex: number, kind: AgentProblemKind, message: string): AgentFinding => ({
    step: stepIndex,
    kind,
    message
  });

  const agentFlow = (slug: string, findings?: AgentFinding[]): LoadedFlow => {
    const made = flow(slug);
    made.flow.audience = FlowAudience.Agent;
    if (findings) {
      made.flow.findings = findings;
    }

    return made;
  };

  it('defaults human flows to human audience and empty findings', () => {
    const { rows, cards } = layoutRecorded([flow('h')], ORIGIN, {}, {});

    expect(rows[0].audience).toBe(FlowAudience.Human);
    expect(rows[0].findings).toEqual([]);
    expect(cards.every((c) => c.findings.length === 0)).toBe(true);
  });

  it('assigns A1, A2 to agent flows and F1, F2 to human flows independently', () => {
    const branch = flow('ab');
    branch.flow.from = { flow: 'a1', step: 2 };
    const humanBranch = flow('hb');
    humanBranch.flow.from = { flow: 'h1', step: 2 };

    const { rows, branches } = layoutRecorded([flow('h1'), agentFlow('a1'), branch, flow('h2'), agentFlow('a2'), humanBranch], ORIGIN, {}, {});

    expect(rows.map((r) => [r.slug, r.id, r.audience])).toEqual([
      ['h1', 'F1', FlowAudience.Human],
      ['a1', 'A1', FlowAudience.Agent],
      ['h2', 'F2', FlowAudience.Human],
      ['a2', 'A2', FlowAudience.Agent]
    ]);
    expect(branches.map((b) => [b.slug, b.id])).toEqual([
      ['hb', 'F1.1'],
      ['ab', 'A1.1']
    ]);
  });

  it('propagates row findings and step-matching findings onto cards', () => {
    const f0 = finding(0, AgentProblemKind.UnlabelledControl, 'No aria-label');
    const f2a = finding(2, AgentProblemKind.NoFeedback, 'No visible update');
    const f2b = finding(2, AgentProblemKind.SilentError, 'Failed silently');
    const { rows, cards } = layoutRecorded([agentFlow('a', [f0, f2a, f2b])], ORIGIN, {}, {});

    expect(rows[0].findings).toEqual([f0, f2a, f2b]);
    expect(cards.map((c) => c.findings)).toEqual([[f0], [], [f2a, f2b]]);
  });

  it('lays out headless tool and api steps with compact height and metadata', () => {
    const headlessFlow: LoadedFlow = {
      flow: {
        name: 'MCP',
        slug: 'mcp',
        start: '',
        viewport: { w: 1280, h: 800 },
        audience: FlowAudience.Agent,
        steps: [
          { url: '', kind: StepKind.Tool, label: 'Search', endpoint: 'feega_search', detail: 'Find items', src: null, box: null, image: '' },
          { url: '', kind: StepKind.Api, label: 'Post', endpoint: 'POST /api/items', detail: 'Create item', src: null, box: null, image: '' }
        ]
      },
      images: {}
    };

    const { cards, rows } = layoutRecorded([headlessFlow], ORIGIN, {}, {});

    expect(rows[0].height).toBe(HEADLESS_CARD_HEIGHT);
    expect(cards[0]).toMatchObject({ headless: true, kind: StepKind.Tool, endpoint: 'feega_search', detail: 'Find items', height: HEADLESS_CARD_HEIGHT });
    expect(cards[1]).toMatchObject({ headless: true, kind: StepKind.Api, endpoint: 'POST /api/items', detail: 'Create item', height: HEADLESS_CARD_HEIGHT });
  });

  it('uses desktop card dimensions when a flow has zero viewport width', () => {
    const zeroViewport: LoadedFlow = {
      flow: {
        name: 'Zero',
        slug: 'zero',
        start: '/',
        viewport: { w: 0, h: 0 },
        audience: FlowAudience.Agent,
        steps: [
          { url: '/', kind: StepKind.Open, label: 'Open /', src: null, box: null, image: '' },
          { url: '', kind: StepKind.Api, label: 'Call API', endpoint: 'GET /api', src: null, box: null, image: '' }
        ]
      },
      images: {}
    };

    const { cards, rows } = layoutRecorded([zeroViewport], ORIGIN, {}, {});

    expect(Number.isFinite(rows[0].height)).toBe(true);
    expect(Number.isFinite(cards[0].height)).toBe(true);
    expect(cards[0].width).toBe(RECORDED_CARD.w);
    expect(cards[0].height).toBe(RECORDED_CARD.h);
  });
});

describe('journey drawing', () => {
  const branch = (): LoadedFlow => {
    const one = flow('b', 2);
    one.flow.from = { flow: 'a', step: 2 };

    return one;
  };
  const scale = RECORDED_CARD.w / 1280;

  it('starts a branch arrow at its own element on the fork step', () => {
    const { cards } = layoutRecorded([pictured(flow('a')), pictured(branch())], ORIGIN, {}, {});
    const fork = cards.find((c) => c.key === 'a#1')!;
    const forked = elementArrows(cards).find((a) => a.key === 'a#1>b#1')!;

    expect(forked.source).toEqual({ x: fork.x + 100 * scale, y: fork.y + 50 * scale, w: 200 * scale, h: 40 * scale });
    expect(forked.from).toEqual({ x: fork.x + 200 * scale, y: fork.y + 90 * scale });
    expect(forked.anchored).toBe(true);
    expect(forked.target).toBe('step 1');
  });

  it('rings the element of a step no arrow leaves', () => {
    const last = flow('a', 2);
    last.flow.steps[1].box = BOX;
    const { cards } = layoutRecorded([pictured(last)], ORIGIN, {}, {});

    expect(endRings(cards)).toEqual([{ x: cards[1].x + 100 * scale, y: cards[1].y + 50 * scale, w: 200 * scale, h: 40 * scale }]);
  });

  it('rings nothing over a card that has no picture', () => {
    const bare = flow('a', 2);
    bare.flow.steps[1].box = BOX;
    const { cards } = layoutRecorded([{ ...bare, images: {} }, branch()], ORIGIN, {}, {});

    expect(endRings(cards.filter((c) => c.flow === 'a'))).toEqual([]);
    expect(elementArrows(cards).map((arrow) => arrow.source).filter(Boolean)).toEqual([]);
  });
});

describe('layoutRecorded and the reason a step failed', () => {
  const failed = resultsOf(flow('a').flow, { index: 1, fault: Fault.Error, detail: 'The form was not sent: Name is not valid' });
  const branch = (): LoadedFlow => ({ ...flow('b', 2), flow: { ...flow('b', 2).flow, from: { flow: 'a', step: 1 } } });
  const next = (results: ReturnType<typeof resultsOf>, detail: CardDetail) => layoutRecorded([flow('a'), flow('c')], ORIGIN, results, {}, detail).rows[1].y;

  it('gives a broken flow room for its reason, so the next one starts lower', () => {
    expect(next(failed, CardDetail.Full) - next({}, CardDetail.Full)).toBe(BROKEN_ROOM);
  });

  it('grows the panel of the broken flow by the same room', () => {
    const height = (results: ReturnType<typeof resultsOf>) => layoutRecorded([flow('a')], ORIGIN, results, {}, CardDetail.Full).rows[0].panelHeight;

    expect(height(failed) - height({})).toBe(BROKEN_ROOM);
  });

  it('moves a branch below the reason of the flow above it', () => {
    const top = (results: ReturnType<typeof resultsOf>) => layoutRecorded([flow('a'), branch()], ORIGIN, results, {}, CardDetail.Full).cards.find((card) => card.flow === 'b')!.y;

    expect(top(failed) - top({})).toBe(BROKEN_ROOM);
  });

  it('adds nothing where the reason only shows on hover', () => {
    expect(next(failed, CardDetail.Brief)).toBe(next({}, CardDetail.Brief));
  });
});
