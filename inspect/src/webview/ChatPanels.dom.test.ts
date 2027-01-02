import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ChatPanels from './ChatPanels.svelte';
import { aiHeard } from './ai-state.svelte';
import { EDGE, EMPTY_PANELS, PanelMode, PanelSide, front, leadRedocked, open, openBeside } from './chat-panels';
import { chatPanels } from './chat-panels-state.svelte';
import { ChatZ } from './chat-stack';
import { QUICK_ASK_SLUG, type AgentDef } from '../agents/agent-def';
import { AiState, ToView, type ChatRow, type HostMessage } from '../messages';

const fallback = { name: 'Feego', slug: QUICK_ASK_SLUG, role: 'lead' } as AgentDef;
const chats: ChatRow[] = [{ id: 'c1', agent: 'claude' as ChatRow['agent'], slug: QUICK_ASK_SLUG, title: 'Giulia', updatedAt: 1, running: false }];
const shared = { context: null, focusTick: 0, tohost: () => undefined, onsee: () => undefined, capture: async () => null };

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  chatPanels.restore(EMPTY_PANELS, () => {});
  chatPanels.held.clear();
  document.body.innerHTML = '';
});

function at(target: EventTarget, type: string, clientX: number, clientY = 20) {
  target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY }));
  flushSync();
}

describe('chat panels header drag', () => {
  it('a docked panel drags from its header, not from a button, and a click changes nothing', () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1440 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 900 });
    chatPanels.restore(openBeside(EMPTY_PANELS, 'c1', PanelSide.Left), () => {});
    mounted = mount(ChatPanels, { target: document.body, props: { shared, defs: [fallback], fallback, chats, listed: false, main: null } });
    flushSync();

    const panel = () => document.querySelector<HTMLElement>('[data-testid=chat-panel]')!;
    const header = panel().querySelector('header')!;
    const title = panel().querySelector('[data-testid=panel-title]')!;
    const button = panel().querySelector('[data-testid=panel-float]')!;
    const hint = () => document.querySelector('[data-testid=panel-landing]');

    expect(panel().dataset.mode).toBe(PanelMode.Docked);

    at(button, 'pointerdown', 200);
    at(header, 'pointermove', 700);
    expect(panel().dataset.mode).toBe(PanelMode.Docked);
    expect(hint()).toBeNull();
    at(header, 'pointerup', 700);

    at(title, 'pointerdown', 200);
    at(header, 'pointermove', 202);
    expect(panel().dataset.mode).toBe(PanelMode.Docked);
    expect(hint()).toBeNull();
    at(header, 'pointerup', 202);
    expect(panel().dataset.mode).toBe(PanelMode.Docked);

    at(title, 'pointerdown', 200);
    at(header, 'pointermove', 700);
    expect(panel().dataset.mode).toBe(PanelMode.Overlay);
    at(header, 'pointermove', 1400);
    expect(hint()).not.toBeNull();
    at(header, 'pointerup', 1400);
    expect(panel().dataset.mode).toBe(PanelMode.Docked);
    expect(panel().dataset.side).toBe(PanelSide.Right);
  });

  it('resizes a docked panel from its inner edge and a floating panel from left and right edges', () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1600 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 900 });
    chatPanels.restore(openBeside(EMPTY_PANELS, 'c1', PanelSide.Left), () => {});
    mounted = mount(ChatPanels, { target: document.body, props: { shared, defs: [fallback], fallback, chats, listed: false, main: null } });
    flushSync();

    const panel = () => document.querySelector<HTMLElement>('[data-testid=chat-panel]')!;
    const divider = () => document.querySelector<HTMLElement>('[data-testid=panel-divider]')!;

    at(divider(), 'pointerdown', 400);
    expect(document.documentElement.style.userSelect).toBe('none');
    at(divider(), 'pointermove', 500);
    expect(panel().style.width).toBe('480px');
    expect(chatPanels.insets.left).toBe(488);
    at(divider(), 'pointerup', 500);
    expect(document.documentElement.style.userSelect).toBe('');

    const floatBtn = panel().querySelector<HTMLElement>('[data-testid=panel-float]')!;
    floatBtn.click();
    flushSync();
    expect(panel().style.width).toBe('480px');

    const west = panel().querySelector<HTMLElement>('[data-edge=w]')!;
    at(west, 'pointerdown', 100);
    at(west, 'pointermove', 140);
    expect(panel().style.width).toBe('440px');
    at(west, 'pointercancel', 140);
    expect(document.documentElement.style.userSelect).toBe('');
  });
});

describe('a floating chat that is not among the live ones', () => {
  const panels = () => chatPanels.layout.panels.length;

  const float = (chat: string) => {
    const sent: HostMessage[] = [];
    chatPanels.restore(openBeside(EMPTY_PANELS, chat, PanelSide.Left), () => {});
    mounted = mount(ChatPanels, { target: document.body, props: { shared: { ...shared, tohost: (message: HostMessage) => void sent.push(message) }, defs: [fallback], fallback, chats, listed: true, main: null } });
    flushSync();

    return () => (sent.find((one) => one.kind === 'ai-open') as { request?: string } | undefined)?.request;
  };

  it('stays open while it is read from disk', () => {
    const request = float('old');

    expect(panels()).toBe(1);
    expect(request()).toBeDefined();
  });

  it('goes once the host says there is no such chat', () => {
    const request = float('old');
    aiHeard({ kind: ToView.AiChat, request: request()!, chat: null, state: AiState.Idle, items: [], modes: [], mode: null, configs: [] });
    flushSync();

    expect(panels()).toBe(0);
  });
});

describe('chat panels stacking', () => {
  it('draws a floating panel above a docked one, even after the docked one is touched', () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1600 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 900 });
    chatPanels.restore(front(open(openBeside(EMPTY_PANELS, 'c1', PanelSide.Left), 'c2'), 1), () => {});
    mounted = mount(ChatPanels, { target: document.body, props: { shared, defs: [fallback], fallback, chats, listed: false, main: null } });
    flushSync();

    const z = (chat: string) => Number(document.querySelector<HTMLElement>(`[data-testid=chat-panel][data-chat=${chat}]`)!.style.zIndex);

    expect(z('c2')).toBeGreaterThan(z('c1'));
    expect(z('c2')).toBeGreaterThan(ChatZ.Window);
    expect(z('c1')).toBeLessThan(ChatZ.Floating);
  });
});

describe('chat panels beside a main chat pushed inward', () => {
  it('keeps the main chat on its side once pushed past the middle', () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1720 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 900 });
    const column = document.createElement('section');
    column.dataset.testid = 'chat-column';
    column.style.setProperty('--outer', '388px');
    Object.defineProperty(column, 'offsetLeft', { value: 676 });
    column.getBoundingClientRect = () => ({ left: 676, width: 530 }) as DOMRect;
    document.body.append(column);
    chatPanels.restore(leadRedocked(openBeside(EMPTY_PANELS, 'c1', PanelSide.Left)), () => {});
    mounted = mount(ChatPanels, { target: document.body, props: { shared, defs: [fallback], fallback, chats, listed: false, main: null } });
    flushSync();

    expect(chatPanels.outer).toBe(388);
  });

  it('measures where the main chat rests, not where it is mid animation', () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1720 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 900 });
    const column = document.createElement('section');
    column.dataset.testid = 'chat-column';
    Object.defineProperty(column, 'offsetLeft', { value: 288 });
    column.getBoundingClientRect = () => ({ left: 274, width: 530 }) as DOMRect;
    document.body.append(column);
    chatPanels.restore(openBeside(EMPTY_PANELS, 'c1', PanelSide.Left), () => {});
    mounted = mount(ChatPanels, { target: document.body, props: { shared, defs: [fallback], fallback, chats, listed: false, main: null } });
    flushSync();

    expect(document.querySelector<HTMLElement>('[data-testid=chat-panel]')!.style.transform).toContain(`${288 + 530 + EDGE}px`);
  });
});

describe('chat panels beside the side bar', () => {
  it('follows the side bar as it closes while the main chat floats', () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1720 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 900 });
    const observed = new Map<Element, () => void>();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private told: () => void) {}
        observe(target: Element) {
          observed.set(target, this.told);
        }
        disconnect() {}
      }
    );
    let side = 288;
    const shell = document.createElement('main');
    shell.className = 'chat-shell floating';
    shell.getBoundingClientRect = () => ({ left: side, width: 1720 - side }) as DOMRect;
    const column = document.createElement('section');
    column.dataset.testid = 'chat-column';
    shell.append(column);
    document.body.append(shell);
    chatPanels.restore(openBeside(EMPTY_PANELS, 'c1', PanelSide.Left), () => {});
    mounted = mount(ChatPanels, { target: document.body, props: { shared, defs: [fallback], fallback, chats, listed: false, main: null } });
    flushSync();

    const panel = () => document.querySelector<HTMLElement>('[data-testid=chat-panel]')!;
    expect(panel().style.transform).toContain(`translate(${288}px`);

    side = 52;
    observed.get(shell)!();
    flushSync();

    expect(panel().style.transform).toContain(`translate(${52}px`);
    vi.unstubAllGlobals();
  });
});

describe('a docked panel squeezed into an overlay', () => {
  it('stays below floating chats', () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 700 });
    chatPanels.restore(openBeside(EMPTY_PANELS, 'c1', PanelSide.Left), () => {});
    mounted = mount(ChatPanels, { target: document.body, props: { shared, defs: [fallback], fallback, chats, listed: false, main: null } });
    flushSync();

    const panel = document.querySelector<HTMLElement>('[data-testid=chat-panel]')!;

    expect(Number(panel.style.zIndex)).toBe(ChatZ.Docked);
  });
});
