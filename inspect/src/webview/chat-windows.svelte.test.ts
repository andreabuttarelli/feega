import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_AGENTS } from '../agents/agent-def';
import { AiState, ToHost, ToView, type ViewMessage } from '../messages';
import { aiHeard } from './ai-state.svelte';
import { WindowState } from './chat-window-states';
import { chatWindows } from './chat-windows.svelte';

describe('restored chat windows', () => {
  it('keeps a window whose chat is only on disk until the host answers, then drops it when missing', () => {
    const tohost = vi.fn();
    const wins = chatWindows({ tohost, chats: () => [], listed: () => true, area: () => ({ x: 0, y: 0, w: 900, h: 700 }), avoid: () => 0, changed: () => undefined });
    const slug = DEFAULT_AGENTS[0].slug;
    const saved = { list: [{ slug, state: WindowState.DockedLeft, back: WindowState.DockedLeft, rect: { x: 0, y: 0, w: 400, h: 500 }, dockWidth: 420, chat: 'on-disk' }], order: [slug] };
    wins.restoreFrom(saved);

    wins.sync(DEFAULT_AGENTS);

    expect(wins.list.map((one) => one.chat)).toEqual(['on-disk']);
    expect(tohost).toHaveBeenCalledWith(expect.objectContaining({ kind: ToHost.AiOpen, chat: 'on-disk' }));

    const opened = tohost.mock.calls.map(([message]) => message).find((message) => message.kind === ToHost.AiOpen);
    aiHeard({ kind: ToView.AiChat, chat: null, request: opened?.request, agent: null, state: AiState.Idle, items: [], modes: [], mode: null, configs: [] } as unknown as ViewMessage);
    wins.sync(DEFAULT_AGENTS);

    expect(wins.list).toEqual([]);
  });
});
