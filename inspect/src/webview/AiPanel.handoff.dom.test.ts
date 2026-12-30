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

describe('a message sent while the agent connects', () => {
  const write = (text: string) => {
    const input = document.querySelector('[data-testid=ai-input]') as HTMLTextAreaElement;
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
  };

  const early = () => {
    ai.agents = [{ id: 'claude', label: 'Claude Code', installed: true, install: '', adapter: false, helpers: true }] as never;
    ai.agent = 'claude';
    ai.state = AiState.Idle;
    const sent: { kind: ToHost; text?: string }[] = [];
    mounted = mount(AiPanel, { target: document.body, props: { column: true, context: null, tohost: (message: { kind: ToHost }) => void sent.push(message), capture: async () => null } });
    flushSync();
    write('make the title shorter');
    (document.querySelector('[data-testid=ai-send]') as HTMLButtonElement).click();
    flushSync();

    return () => sent.filter((message) => message.kind === ToHost.AiSend).map((message) => message.text);
  };

  it('leaves once, by itself, when the agent is ready', () => {
    const texts = early();
    expect(texts()).toEqual([]);

    ai.state = AiState.Ready;
    flushSync();

    expect(texts()).toEqual(['make the title shorter']);
  });

  it('stays in the box when the person kept writing', () => {
    const texts = early();
    write('make the title shorter and');

    ai.state = AiState.Ready;
    flushSync();

    expect(texts()).toEqual([]);
  });
});
