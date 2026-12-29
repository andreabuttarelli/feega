import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiState, ToHost } from '../messages';
import { AcpId } from '../host/ai/acp-agents';
import PhoneFeego from './PhoneFeego.svelte';
import { ai } from './ai-state.svelte';
import { chatFaces } from './chat-faces.svelte';
import { faceSeed } from './chat-panels';
import { lookBook } from './look-book.svelte';
import { SheetKind } from './phone';

let mounted: ReturnType<typeof mount> | null = null;
const tohost = vi.fn();
const onover = vi.fn();

beforeEach(() => {
  Object.assign(ai, { agents: [{ id: AcpId.Claude, label: 'Claude Code', installed: true, adapter: false, install: '' }], agentsHeard: true, listed: true, agent: AcpId.Claude, chat: 'c1', state: AiState.Ready, chats: [{ id: 'c1', title: 'Margherita', named: true }], items: [] });
  chatFaces.hear(ai.chats);
});

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  tohost.mockClear();
  onover.mockClear();
});

const routines = createRawSnippet(() => ({ render: () => '<p data-testid="routines-here">routines</p>' }));

const show = (over: SheetKind) => {
  mounted = mount(PhoneFeego, { target: document.body, props: { open: true, def: { slug: 'designer', name: 'Feego' }, store: ai, over, onover, routines, tohost, capture: async () => null, context: null, onsee: () => undefined, onclose: () => undefined } as never });
  flushSync();
};

const find = <E extends HTMLElement = HTMLButtonElement>(id: string) => document.querySelector<E>(`[data-testid="${id}"]`)!;

const click = (id: string) => (find(id).click(), flushSync());

describe('the agent at the top of the phone chat', () => {
  it('shows the living face and the name of the chat, and opens it', () => {
    show(SheetKind.Feego);

    expect(find('phone-agent-head').textContent).toContain('Margherita');
    expect(find('phone-agent-head').querySelector('.mark')).not.toBeNull();
    click('phone-agent-head');

    expect(onover).toHaveBeenCalledWith(SheetKind.FeegoAgent);
  });

  it('dresses this chat from the sheet', () => {
    show(SheetKind.FeegoAgent);
    click('phone-agent-avatar');
    click('face-shape-hexagon');

    expect(tohost).toHaveBeenCalledWith(expect.objectContaining({ kind: ToHost.FeegoFaceSet, chat: 'c1', look: expect.objectContaining({ shape: 'hexagon' }) }));
  });

  it('shows the routines of the project', () => {
    show(SheetKind.FeegoAgent);
    click('phone-agent-routines');

    expect(find('routines-here')).not.toBeNull();
  });

  it('adds things from a plus that opens the desktop menu in a sheet', () => {
    show(SheetKind.Feego);
    const plus = find('ai-more');
    expect(plus.querySelector('.mark')).toBeNull();
    plus.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    plus.dispatchEvent(new Event('pointerup', { bubbles: true }));
    plus.click();
    flushSync();

    expect(onover).toHaveBeenCalledWith(SheetKind.FeegoAdd);
  });

  it('lists what the desktop plus lists', () => {
    show(SheetKind.FeegoAdd);
    const rows = [...find('phone-add').querySelectorAll('[data-testid^="menu-row-"]')].map((row) => row.getAttribute('data-testid')!.replace('menu-row-', ''));

    expect(rows).toEqual(expect.arrayContaining(['files', 'apps', 'provider', 'model', 'reasoning', 'asks']));
  });
});

describe('a chat on a phone before anything else', () => {
  const dressHexagon = () => (click('phone-agent-avatar'), click('face-shape-hexagon'));

  it('keeps the name and face of the chat when the project has no lead agent', () => {
    mounted = mount(PhoneFeego, { target: document.body, props: { open: true, def: null, store: null, over: SheetKind.FeegoAgent, onover, routines, tohost, capture: async () => null, context: null, onsee: () => undefined, onclose: () => undefined } as never });
    flushSync();

    expect(find('phone-agent-head').textContent).toContain('Margherita');
    dressHexagon();
    expect(tohost).toHaveBeenCalledWith(expect.objectContaining({ kind: ToHost.FeegoFaceSet, chat: 'c1' }));
  });

  it('wears the picked face while the chat has no messages', () => {
    ai.chat = 'draft';
    show(SheetKind.FeegoAgent);
    dressHexagon();

    expect(lookBook.lookOf(faceSeed('draft')).shape).toBe('hexagon');
  });
});
