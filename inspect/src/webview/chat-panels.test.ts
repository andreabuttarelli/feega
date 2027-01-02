import { describe, expect, it } from 'vitest';
import type { ChatRow } from '../messages';
import { QUICK_ASK_SLUG } from '../agents/agent-def';
import { DOCKED_MAX, EDGE, EMPTY_PANELS, PANEL_MIN, PANEL_WIDTH, PanelMode, PanelSide, STAGE_MIN, arrange, arranged, close, dockHint, dropPanel, front, move, open, openBeside, placeChats, rectsOf, resize, resizePanel, setMode, setSide, searchChats, onePlace, leadRedocked, panelsOf, RAIL_PX, type Panels } from './chat-panels';
import { FLOAT_MIN } from './chat-float';
import { Edge } from './window-geometry';

const chat = (id: string, over: Partial<ChatRow> = {}): ChatRow => ({ id, agent: 'claude' as ChatRow['agent'], slug: QUICK_ASK_SLUG, title: id, updatedAt: 1, running: false, ...over });
const VIEW = { w: 1440, h: 900, left: 52, main: { x: 52, w: 512, side: PanelSide.Left } };

describe('the open chats', () => {
  it('searches titles and last lines, newest first', () => {
    const chats = [chat('a', { title: 'Pricing', updatedAt: 1 }), chat('b', { title: 'Hero', last: 'pricing table fixed', updatedAt: 2 }), chat('c', { title: 'Seo' })];

    expect(searchChats(chats, 'PRIC').map((one) => one.id)).toEqual(['b', 'a']);
  });
});

describe('the chat panels', () => {
  const three = ['a', 'b', 'c'].reduce((layout, id) => open(layout, id), EMPTY_PANELS);

  it('opens any number of chats, overlays by default, one panel per chat', () => {
    expect(three.panels.map((one) => [one.chat, one.mode])).toEqual([['a', PanelMode.Overlay], ['b', PanelMode.Overlay], ['c', PanelMode.Overlay]]);
    expect(open(three, 'a').panels).toHaveLength(3);
    expect(open(three, 'a').panels.at(-1)!.chat).toBe('a');
  });

  it('docks at most two columns, the fixed one included', () => {
    const [a, b] = three.panels;
    const docked = setMode(setMode(three, a.key, PanelMode.Docked), b.key, PanelMode.Docked);

    expect(docked.panels.filter((one) => one.mode === PanelMode.Docked)).toHaveLength(DOCKED_MAX - 1);
  });

  it('pushes the page by the docked width on its side only', () => {
    const [a] = three.panels;
    const docked = setSide(setMode(three, a.key, PanelMode.Docked), a.key, PanelSide.Right);

    expect(placeChats(docked, VIEW).insets.left).toBe(0);
    expect(placeChats(docked, VIEW).insets.right).toBeGreaterThan(300);
    expect(placeChats(three, VIEW).insets).toEqual({ left: 0, right: 0 });
  });

  it('keeps an overlay on screen wherever it is dragged', () => {
    const [a] = three.panels;
    const far = move(three, a.key, { x: 9000, y: -50 });
    const rect = rectsOf(far, VIEW).get(a.key)!;

    expect(rect.x + rect.w).toBeLessThanOrEqual(VIEW.w);
    expect(rect.y).toBeGreaterThanOrEqual(0);
  });

  it('floats a docked panel when the window is too narrow for it', () => {
    const [a] = three.panels;
    const rect = rectsOf(setMode(three, a.key, PanelMode.Docked), { ...VIEW, w: 800 }).get(a.key)!;

    expect(rect.docked).toBe(false);
    expect(rect.x + rect.w).toBeLessThanOrEqual(800);
  });

  it('brings the touched panel to the front and closes it', () => {
    const [a] = three.panels;

    expect(front(three, a.key).panels.at(-1)!.key).toBe(a.key);
    expect(close(three, a.key).panels).toHaveLength(2);
  });

  it('turns a chat step of feega_show into an arrangement, by id or title', () => {
    const chats = [chat('a', { title: 'Pricing' }), chat('b', { title: 'Hero' })];
    const opened = open(EMPTY_PANELS, 'a');

    expect(arranged(opened, chats, { target: 'hero', value: 'right', mode: 'docked' }, new Set()).layout.panels.at(-1)).toMatchObject({ chat: 'b', side: PanelSide.Right, mode: PanelMode.Docked });
    expect(arranged(opened, chats, { target: 'a', on: false }, new Set()).layout.panels).toEqual([]);
    expect(arranged(opened, chats, { target: 'seo' }, new Set()).problem).toContain('Pricing, Hero');
  });

  it('refuses to move a panel in use or to dock a third column', () => {
    const chats = [chat('a'), chat('b')];
    const docked = setMode(open(open(EMPTY_PANELS, 'a'), 'b'), 1, PanelMode.Docked);

    expect(arranged(docked, chats, { target: 'a', value: 'right' }, new Set([1])).problem).toContain('using');
    expect(arranged(docked, chats, { target: 'b', mode: 'docked' }, new Set()).problem).toContain('two');
  });

  it('starts an overlay past the docked panel on its side, whatever the panel order', () => {
    const WIDE = { w: 1800, h: 1000, main: { x: 52, w: 512, side: PanelSide.Left } };

    for (const side of [PanelSide.Left, PanelSide.Right]) {
      const opened = openBeside(openBeside(EMPTY_PANELS, 'a', side), 'b', side);
      const [a, b] = opened.panels;
      for (const layout of [opened, front(opened, a.key)]) {
        const rects = rectsOf(layout, WIDE);
        expect(rects.get(a.key)!.docked).toBe(true);
        expect(rects.get(b.key)!.docked).toBe(false);
        expect(side === PanelSide.Left ? rects.get(b.key)!.x >= rects.get(a.key)!.x + rects.get(a.key)!.w : rects.get(b.key)!.x + rects.get(b.key)!.w <= rects.get(a.key)!.x).toBe(true);
      }
    }
  });

  it('lets an agent arrange every panel but the one the person is using', () => {
    const [a, b] = three.panels;
    const after = arrange(three, [{ chat: 'a', close: true }, { chat: 'b', mode: PanelMode.Docked, side: PanelSide.Right }, { chat: 'd' }], new Set([a.key]));

    expect(after.panels.map((one) => one.chat).sort()).toEqual(['a', 'b', 'c', 'd']);
    expect(after.panels.find((one) => one.key === b.key)).toMatchObject({ mode: PanelMode.Docked, side: PanelSide.Right });
  });
});

describe('a saved layout', () => {
  it('keeps the main chat in the main column and one panel per chat', () => {
    const saved = { panels: [open(EMPTY_PANELS, 'a').panels[0], { ...open(EMPTY_PANELS, 'b').panels[0], key: 2 }, { ...open(EMPTY_PANELS, 'b').panels[0], key: 3 }] };

    expect(onePlace(saved, 'a').panels.map((one) => one.key)).toEqual([2]);
  });

  it('defaults an old layout without width to 380', () => {
    const saved = { panels: [{ key: 1, chat: 'a', mode: PanelMode.Docked, side: PanelSide.Right, at: null }] };
    const rect = rectsOf(saved, VIEW).get(1)!;

    expect(rect.w).toBe(PANEL_WIDTH);
    expect(placeChats(saved, VIEW).insets.right).toBe(PANEL_WIDTH + EDGE);
  });
});

describe('panel width', () => {
  const WIDE = { w: 1600, h: 900, left: 52, main: { x: 52, w: 512, side: PanelSide.Left } };

  it('clamps width to PANEL_MIN and keeps STAGE_MIN for the page', () => {
    const docked = openBeside(EMPTY_PANELS, 'a', PanelSide.Right);
    const narrow = resize(docked, 1, 120, WIDE);
    const wide = resize(docked, 1, 9000, WIDE);
    const placed = placeChats(wide, WIDE);

    expect(rectsOf(narrow, WIDE).get(1)!.w).toBe(PANEL_MIN);
    expect(placed.stage.w).toBe(STAGE_MIN);
    expect(placed.insets.right).toBe(placed.rects.get(1)!.w + EDGE);
  });

  it('uses the panel width in insets, dockHint, and across dock and float', () => {
    const docked = resize(openBeside(EMPTY_PANELS, 'a', PanelSide.Right), 1, 500, WIDE);
    const floated = setMode(docked, 1, PanelMode.Overlay);
    const hint = dockHint(floated, 1, PanelSide.Right, { x: 1200, y: 40 }, WIDE);
    const redocked = dropPanel(floated, 1, PanelSide.Right, { x: 1200, y: 40 });

    expect(placeChats(docked, WIDE).insets.right).toBe(500 + EDGE);
    expect(rectsOf(floated, WIDE).get(1)!.w).toBe(500);
    expect(hint?.w).toBe(500);
    expect(rectsOf(redocked, WIDE).get(1)!.w).toBe(500);
    expect(dockHint(floated, 1, PanelSide.Right, { x: 1200, y: 40 }, VIEW)).toBeNull();
  });
});

describe('a floating panel size', () => {
  const WIDE = { w: 1600, h: 900, left: 52, main: { x: 52, w: 512, side: PanelSide.Left } };
  const floating = () => move(open(EMPTY_PANELS, 'a'), 1, { x: 300, y: 100 });
  const rectOf = (layout: Panels, view = WIDE) => rectsOf(layout, view).get(1)!;

  it('resizes from the bottom, the right, a corner and the top left', () => {
    const start = rectOf(floating());

    expect(rectOf(resizePanel(floating(), 1, start, Edge.S, 0, 80, WIDE))).toEqual({ ...start, h: start.h + 80 });
    expect(rectOf(resizePanel(floating(), 1, start, Edge.E, 60, 0, WIDE))).toEqual({ ...start, w: start.w + 60 });
    expect(rectOf(resizePanel(floating(), 1, start, Edge.SE, 60, 50, WIDE))).toEqual({ ...start, w: start.w + 60, h: start.h + 50 });
    expect(rectOf(resizePanel(floating(), 1, start, Edge.NW, 40, 30, WIDE))).toEqual({ x: start.x + 40, y: start.y + 30, w: start.w - 40, h: start.h - 30, docked: false });
  });

  it('clamps to the main floating chat limits and to the window', () => {
    const start = rectOf(floating());
    const tiny = rectOf(resizePanel(floating(), 1, start, Edge.NW, 9999, 9999, WIDE));
    const huge = rectOf(resizePanel(floating(), 1, start, Edge.SE, 9999, 9999, WIDE));

    expect([tiny.w, tiny.h]).toEqual([FLOAT_MIN.w, FLOAT_MIN.h]);
    expect(huge.x + huge.w).toBe(WIDE.w - EDGE);
    expect(huge.y + huge.h).toBe(WIDE.h - EDGE);
  });

  it('keeps its size across a reload and stays inside a shrunken window', () => {
    const start = rectOf(floating());
    const sized = resizePanel(floating(), 1, start, Edge.SE, 120, 90, WIDE);
    const reloaded = JSON.parse(JSON.stringify(sized)) as Panels;
    const small = { ...WIDE, w: 700, h: 500 };
    const rect = rectOf(reloaded, small);

    expect(rectOf(sized).h).toBe(start.h + 90);
    expect(rectOf(reloaded)).toEqual(rectOf(sized));
    expect(rect.w).toBeLessThanOrEqual(small.w - EDGE * 2);
    expect(rect.h).toBeLessThanOrEqual(small.h - EDGE * 2);
    expect(rect.x).toBeGreaterThanOrEqual(EDGE);
    expect(rect.y).toBeGreaterThanOrEqual(EDGE);
    expect(rect.x + rect.w).toBeLessThanOrEqual(small.w - EDGE);
    expect(rect.y + rect.h).toBeLessThanOrEqual(small.h - EDGE);
  });

  it('docked panels still resize only sideways', () => {
    const docked = openBeside(EMPTY_PANELS, 'a', PanelSide.Right);
    const start = rectsOf(docked, WIDE).get(1)!;

    expect(rectsOf(resizePanel(docked, 1, start, Edge.S, 0, 120, WIDE), WIDE).get(1)).toEqual(start);
    expect(rectsOf(resizePanel(docked, 1, start, Edge.W, -40, 0, WIDE), WIDE).get(1)!.w).toBe(start.w + 40);
  });

  it('keeps its size while moved by the head', () => {
    const start = rectOf(floating());
    const sized = resizePanel(floating(), 1, start, Edge.SE, 60, 40, WIDE);

    expect(rectOf(move(sized, 1, { x: 200, y: 150 }))).toMatchObject({ x: 200, y: 150, w: start.w + 60, h: start.h + 40 });
  });
});

describe('the order of docked chats', () => {
  const RIGHT = { ...VIEW, main: { x: VIEW.w - 520, w: 512, side: PanelSide.Right } };
  const beside = openBeside(EMPTY_PANELS, 'a', PanelSide.Left);

  it('puts the main chat, docked again, right of the chat docked before it', () => {
    const placed = placeChats(leadRedocked(beside), VIEW);

    expect(placed.rects.get(1)!.x).toBe(RAIL_PX);
    expect(placed.outer).toBe(PANEL_WIDTH + EDGE);
    expect(placed.insets.left).toBe(0);
  });

  it('puts a panel, docked again, right of the main chat', () => {
    const floated = setMode(leadRedocked(beside), 1, PanelMode.Overlay);
    const placed = placeChats(setMode(floated, 1, PanelMode.Docked), VIEW);

    expect(placed.rects.get(1)!.x).toBe(VIEW.main.x + VIEW.main.w + EDGE);
    expect(placed.outer).toBe(0);
  });

  it('puts a panel, docked again, right of a main chat on the right side', () => {
    const opened = openBeside(EMPTY_PANELS, 'a', PanelSide.Right);
    expect(placeChats(opened, RIGHT).outer).toBe(0);
    const placed = placeChats(setMode(setMode(opened, 1, PanelMode.Overlay), 1, PanelMode.Docked), RIGHT);

    expect(placed.rects.get(1)!.x).toBe(VIEW.w - PANEL_WIDTH - EDGE);
    expect(placed.outer).toBe(PANEL_WIDTH + EDGE);
  });

  it('keeps the order through a restart and leaves older layouts where they were', () => {
    const redocked = leadRedocked(beside);
    const older = { panels: [{ key: 1, chat: 'a', mode: PanelMode.Docked, side: PanelSide.Right, at: null }] };

    expect(panelsOf(JSON.parse(JSON.stringify(redocked)))).toEqual(redocked);
    expect(panelsOf(older)).toEqual(older);
    expect(placeChats(older, RIGHT).outer).toBe(0);
  });
});

describe('the chats beside a wide side bar', () => {
  const SIDE = 288;
  const floated = { w: 1720, h: 900, left: SIDE, main: { x: SIDE, w: 0, side: PanelSide.Left } };
  const narrow = { ...floated, w: 900 };
  const docked = openBeside(EMPTY_PANELS, 'a', PanelSide.Left);
  const floating = open(EMPTY_PANELS, 'a');

  it('docks at the edge of the side bar while the main chat floats', () => {
    expect(rectsOf(docked, floated).get(1)!.x).toBe(SIDE + EDGE);
    expect(rectsOf(openBeside(EMPTY_PANELS, 'a', PanelSide.Left), { ...floated, main: { x: 1200, w: 500, side: PanelSide.Right } }).get(1)!.x).toBe(SIDE);
  });

  it('never starts, moves or stretches a floating chat under the side bar', () => {
    const moved = move(floating, 1, { x: 0, y: 40 });
    const stretched = resizePanel(moved, 1, rectsOf(moved, floated).get(1)!, Edge.W, -600, 0, floated);

    expect(rectsOf(floating, floated).get(1)!.x).toBeGreaterThanOrEqual(SIDE);
    expect(rectsOf(moved, floated).get(1)!.x).toBe(SIDE);
    expect(rectsOf(stretched, floated).get(1)!.x).toBe(SIDE);
  });

  it('keeps the stage in a narrow window', () => {
    const rect = rectsOf(docked, narrow).get(1)!;

    expect(rect.docked).toBe(false);
    expect(rect.x).toBeGreaterThanOrEqual(SIDE + EDGE);
    expect(rect.x + rect.w).toBeLessThanOrEqual(narrow.w - EDGE);
  });
});

it('starts an overlay past a docked panel kept before the main chat', () => {
  const view = { w: 1800, h: 1000, left: 52, main: { x: 52, w: 512, side: PanelSide.Left } };
  const layout = open(leadRedocked(openBeside(EMPTY_PANELS, 'a', PanelSide.Left)), 'b');
  const [a, b] = layout.panels;
  const placed = rectsOf({ panels: [a, { ...b, side: PanelSide.Left }] }, view);

  expect(placed.get(b.key)!.x).toBeGreaterThanOrEqual(placed.get(a.key)!.x + placed.get(a.key)!.w + view.main.w);
});
