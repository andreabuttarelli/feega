import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { AiState, ToHost } from '../messages';
import AiPanel from './AiPanel.svelte';
import { ai, aiRun } from './ai-state.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

describe('a message prepared by the app', () => {
  it('carries its context when nothing is selected on the page', () => {
    ai.agents = [{ id: 'claude', label: 'Claude Code', installed: true, install: '', adapter: false, helpers: true }] as never;
    ai.agent = 'claude';
    ai.state = AiState.Ready;
    const sent: { kind: ToHost; context?: string | null }[] = [];
    mounted = mount(AiPanel, { target: document.body, props: { column: true, context: null, tohost: (message: { kind: ToHost }) => void sent.push(message), capture: async () => null } });

    aiRun('Bring in my design.', [], 'the design data');
    flushSync();
    (document.querySelector('[data-testid=ai-send]') as HTMLButtonElement).click();
    flushSync();

    expect(sent.find((message) => message.kind === ToHost.AiSend || message.kind === ToHost.AiStart)?.context).toBe('the design data');
  });
});
