import { describe, expect, it } from 'vitest';
import type { ChatRow } from '../messages';
import { QUICK_ASK_SLUG } from '../agents/agent-def';
import { DOCKED_MAX, EDGE, EMPTY_PANELS, PANEL_MIN, PANEL_WIDTH, PanelMode, PanelSide, STAGE_MIN, arrange, arranged, close, dockHint, dockedInsets, dropPanel, front, move, open, openBeside, placeChats, rectsOf, resize, setMode, setSide, searchChats, onePlace } from './chat-panels';

const chat = (id: string, over: Partial<ChatRow> = {}): ChatRow => ({ id, agent: 'claude' as ChatRow['agent'], slug: QUICK_ASK_SLUG, title: id, updatedAt: 1, running: false, ...over });
const VIEW = { w: 1440, h: 900, main: { x: 52, w: 512, side: PanelSide.Left } };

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

    expect(dockedInsets(docked, VIEW).left).toBe(0);
    expect(dockedInsets(docked, VIEW).right).toBeGreaterThan(300);
    expect(dockedInsets(three, VIEW)).toEqual({ left: 0, right: 0 });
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
    expect(dockedInsets(saved, VIEW).right).toBe(PANEL_WIDTH + EDGE);
  });
});

describe('panel width', () => {
  const WIDE = { w: 1600, h: 900, main: { x: 52, w: 512, side: PanelSide.Left } };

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

    expect(dockedInsets(docked, WIDE).right).toBe(500 + EDGE);
    expect(rectsOf(floated, WIDE).get(1)!.w).toBe(500);
    expect(hint?.w).toBe(500);
    expect(rectsOf(redocked, WIDE).get(1)!.w).toBe(500);
    expect(dockHint(floated, 1, PanelSide.Right, { x: 1200, y: 40 }, VIEW)).toBeNull();
  });
});
