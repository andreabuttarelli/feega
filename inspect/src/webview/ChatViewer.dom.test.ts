import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiState } from '../messages';
import { ItemKind } from '../host/ai/transcript';
import { ToolStatus } from '../host/ai/agent-session';
import AiPanel from './AiPanel.svelte';
import ChatWindow from './ChatWindow.svelte';
import { ai, chatState } from './ai-state.svelte';
import { WindowState } from './chat-window-states';

let mounted: ReturnType<typeof mount> | null = null;

const PNG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).toString('base64');

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  ai.agents = [];
  ai.agent = null;
  ai.pictures = {};
  ai.state = AiState.Idle;
});

describe('the chat viewer', () => {
  it('opens in a dialog from a floating chat window', () => {
    ai.agents = [{ id: 'claude', label: 'Claude Code', installed: true } as never];
    ai.agent = 'claude';
    ai.state = AiState.Ready;
    ai.pictures = { h1: { mimeType: 'image/png', data: PNG } };
    const store = chatState();
    store.state = AiState.Ready;
    store.agent = 'claude';
    store.items = [{ kind: ItemKind.Tool, tool: { id: 't1', title: 'screenshot', kind: 'read', status: ToolStatus.Done, diffs: [], images: [{ hash: 'h1', mimeType: 'image/png' }] } }];
    const rect = { x: 40, y: 40, w: 360, h: 520 };
    const noop = () => undefined;
    mounted = mount(ChatWindow, {
      target: document.body,
      props: {
        win: { slug: 'claude', state: WindowState.Floating, back: WindowState.DockedLeft, rect, dockWidth: 360, chat: null },
        def: { name: 'Claude Code', slug: 'claude', role: 'designer' } as never,
        store,
        rect,
        area: { x: 0, y: 0, w: 800, h: 600 },
        z: 1,
        front: true,
        onfocus: noop,
        onminimise: noop,
        onexpand: noop,
        onclose: noop,
        onmove: noop,
        onresize: noop,
        onwidth: noop,
        ondock: noop,
        onfloat: noop,
        onsnap: noop,
        settings: false,
        onsettings: noop,
        onsave: noop,
        onremove: noop,
        context: null,
        tohost: vi.fn(),
        capture: async () => null
      }
    });
    flushSync();

    expect(document.querySelector('[data-testid=chat-window]')).not.toBeNull();
    (document.querySelector('[data-testid=chat-thumb]') as HTMLButtonElement).click();
    flushSync();

    const dialog = document.querySelector<HTMLDialogElement>('dialog[data-testid=chat-viewer]');
    expect(dialog).not.toBeNull();
    expect(dialog!.open).toBe(true);
    expect(dialog!.querySelector('[data-testid=chat-viewer-download]')).not.toBeNull();
  });

  it('opens the same viewer from a user image', () => {
    ai.agents = [{ id: 'claude', label: 'Claude Code', installed: true } as never];
    ai.agent = 'claude';
    ai.state = AiState.Ready;
    ai.pictures = { u1: { mimeType: 'image/png', data: PNG } };
    const store = chatState();
    store.state = AiState.Ready;
    store.agent = 'claude';
    store.items = [{ kind: ItemKind.User, text: 'look', context: null, images: [{ hash: 'u1', mimeType: 'image/png' }] }];
    mounted = mount(AiPanel, { target: document.body, props: { store, context: null, tohost: vi.fn(), capture: async () => null } });
    flushSync();

    (document.querySelector('.sent-image') as HTMLButtonElement).click();
    flushSync();

    const dialog = document.querySelector<HTMLDialogElement>('dialog[data-testid=chat-viewer]');
    expect(dialog).not.toBeNull();
    expect(dialog!.open).toBe(true);
    expect(dialog!.querySelector('[data-testid=ai-zoom]')).not.toBeNull();
    expect(dialog!.querySelector('[data-testid=chat-viewer-download]')).not.toBeNull();
  });
});
