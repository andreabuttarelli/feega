vi.hoisted(() => {
  globalThis.WebSocket = class {
    close() {}
    send() {}
    addEventListener() {}
  } as never;
});

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiState, ToView } from '../messages';
import { AgentEventKind } from '../host/ai/agent-session';
import { ChatDetail, DETAIL_DEFAULT } from '../chat-detail';
import AiPanel from './AiPanel.svelte';
import { chatDetail } from './chat-detail.svelte';
import { ai, aiHeard } from './ai-state.svelte';

let mounted: ReturnType<typeof mount> | null = null;

const open = () => {
  ai.agents = [{ id: 'claude', label: 'Claude Code', installed: true } as never];
  ai.agent = 'claude';
  ai.state = AiState.Busy;
  ai.items = [];
  mounted = mount(AiPanel, { target: document.body, props: { context: null, tohost: vi.fn(), capture: async () => null } });
  flushSync();
};

const stream = (kind: AgentEventKind.Text | AgentEventKind.Thought, text: string) => {
  aiHeard({ kind: ToView.AiEvent, event: { kind, text } } as never);
  flushSync();
};

const reply = () => document.querySelector('.agent') as HTMLElement;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  ai.items = [];
  ai.agent = null;
  ai.agents = [];
  ai.state = AiState.Idle;
  chatDetail.level = DETAIL_DEFAULT;
});

describe('a streaming agent message', () => {
  it('grows chunk by chunk', () => {
    open();
    const seen: string[] = [];
    for (const piece of ['The ', 'build ', 'is ', 'green.']) {
      stream(AgentEventKind.Text, piece);
      seen.push((reply().textContent ?? '').trim());
    }

    expect(seen).toEqual(['The', 'The build', 'The build is', 'The build is green.']);
  });

  it('does not touch a finished paragraph while the next one grows', () => {
    open();
    stream(AgentEventKind.Text, 'First paragraph.\n\nSec');
    const first = reply().querySelector('p');

    stream(AgentEventKind.Text, 'ond ');
    stream(AgentEventKind.Text, 'paragraph.');

    expect(reply().querySelector('p')).toBe(first);
    expect(reply().querySelectorAll('p')).toHaveLength(2);
    expect(reply().textContent).toBe('First paragraph.Second paragraph.');
  });

  it('shows an unfinished code block as code and keeps one block through blank lines', () => {
    open();
    stream(AgentEventKind.Text, 'Run:\n\n```sh\nnpm i\n');
    expect(reply().querySelectorAll('pre')).toHaveLength(1);

    stream(AgentEventKind.Text, '\nnpm test\n');
    stream(AgentEventKind.Text, '```\n\nDone.');

    expect(reply().querySelectorAll('pre')).toHaveLength(1);
    expect(reply().querySelector('pre code')?.textContent).toBe('npm i\n\nnpm test');
  });

  it('streams the thought into a collapsed disclosure', () => {
    chatDetail.level = ChatDetail.Full;
    open();
    stream(AgentEventKind.Thought, 'Let me ');
    stream(AgentEventKind.Thought, 'check.');
    const thought = document.querySelector('details.thought') as HTMLDetailsElement;

    expect(thought.open).toBe(false);
    expect(thought.textContent).toContain('Let me check.');
  });
});
