import { describe, expect, it } from 'vitest';
import type { ChatRow } from '../messages';
import { QUICK_ASK_SLUG } from '../agents/agent-def';
import { DOCKED_MAX, EMPTY_PANELS, PanelMode, PanelSide, arrange, arranged, close, dockedInsets, front, move, open, pick, rectsOf, remember, setMode, setSide, searchChats, tilesOf, faceSeed } from './chat-panels';

const chat = (id: string, over: Partial<ChatRow> = {}): ChatRow => ({ id, agent: 'claude' as ChatRow['agent'], slug: QUICK_ASK_SLUG, title: id, updatedAt: 1, running: false, ...over });
const VIEW = { w: 1440, h: 900, main: { x: 52, w: 512, side: PanelSide.Left } };

describe('the open chats', () => {
  it('lists what was opened in order, then the current one and whatever is working', () => {
    const chats = [chat('a'), chat('b', { running: true }), chat('c'), chat('d'), chat('sub', { parent: 'a', running: true })];

    expect(tilesOf(chats, ['c', 'gone'], 'a').map((one) => one.id)).toEqual(['c', 'a', 'b']);
  });

  it('keeps the project face for the first chat and gives each other chat its own', () => {
    const chats = [chat('b', { createdAt: 2 }), chat('a', { createdAt: 1 }), chat('c', { createdAt: 3, slug: 'writer' })];

    expect(['a', 'b', 'c'].map((id) => faceSeed(chats, id))).toEqual([QUICK_ASK_SLUG, 'chat:b', 'chat:c']);
    expect(faceSeed(chats, null)).toBe(QUICK_ASK_SLUG);
  });

  it('remembers a chat once', () => {
    expect(remember(remember(EMPTY_PANELS, 'a'), 'a').opened).toEqual(['a']);
  });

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

  it('brings the touched panel to the front and closes without losing the chat from the open list', () => {
    const [a] = three.panels;

    expect(front(three, a.key).panels.at(-1)!.key).toBe(a.key);
    expect(close(three, a.key).panels).toHaveLength(2);
    expect(close(three, a.key).opened).toEqual(['a', 'b', 'c']);
  });

  it('switches the chat of a panel', () => {
    const [a] = three.panels;

    expect(pick(three, a.key, 'z').panels.find((one) => one.key === a.key)!.chat).toBe('z');
    expect(pick(three, a.key, 'b').panels.at(-1)!.chat).toBe('b');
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

  it('lets an agent arrange every panel but the one the person is using', () => {
    const [a, b] = three.panels;
    const after = arrange(three, [{ chat: 'a', close: true }, { chat: 'b', mode: PanelMode.Docked, side: PanelSide.Right }, { chat: 'd' }], new Set([a.key]));

    expect(after.panels.map((one) => one.chat).sort()).toEqual(['a', 'b', 'c', 'd']);
    expect(after.panels.find((one) => one.key === b.key)).toMatchObject({ mode: PanelMode.Docked, side: PanelSide.Right });
  });
});
