vi.hoisted(() => {
  globalThis.PointerEvent = class extends MouseEvent {
    pointerType = 'mouse';
  } as never;
  globalThis.WebSocket = class {
    close() {}
    send() {}
    addEventListener() {}
  } as never;
});

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiState, DiffLineKind, ToHost, ToView, type HostMessage } from '../messages';
import { FileKind, RunStatus, type RunView } from '../host/agent-runs/run-view';
import { AcpId } from '../host/ai/acp-agents';
import AgentReview from './AgentReview.svelte';
import AiPanel from './AiPanel.svelte';
import ChangesList from './ChangesList.svelte';
import { ai, aiHeard, aiRun } from './ai-state.svelte';

vi.mock('./host', async (importOriginal) => ({ ...(await importOriginal<object>()), toHost: () => undefined }));

const RUN: RunView = {
  id: 'r1',
  chat: 'chat-1',
  agent: 'Claude Code',
  prompt: 'make it rounder',
  status: RunStatus.Review,
  summary: 'Rounded the card corners.',
  plan: ['Edit card.css'],
  files: [{ path: 'src/card.css', kind: FileKind.Modified, diff: { path: 'src/card.css', added: 1, removed: 1, hunks: [{ lines: [{ kind: DiffLineKind.Removed, text: 'border-radius: 4px;', old: 2 }, { kind: DiffLineKind.Added, text: 'border-radius: 16px;', now: 2 }] }] } }],
  conflicts: [],
  note: null
};

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  ai.run = false;
  ai.runContext = null;
  ai.runs = [];
  ai.draft = null;
  ai.picked = [];
});

const q = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

function review(run: RunView) {
  const handlers = { onapprove: vi.fn(), onreject: vi.fn(), onagain: vi.fn(), onenter: vi.fn() };
  mounted = mount(AgentReview, { target: document.body, props: { run, ...handlers } });
  flushSync();

  return handlers;
}

describe('the review row', () => {
  it('says how many files changed and opens their diff on a click', () => {
    review(RUN);

    expect(q('agent-review-diff')).toBeNull();
    expect(q('agent-review-stat')?.textContent).toBe('1 file changed');
    q('agent-review-stat')!.click();
    flushSync();

    expect(q('agent-review-files')?.textContent).toContain('src/card.css');
    expect(q('agent-review-diff')?.textContent).toContain('border-radius: 16px;');
  });

  it('does not repeat the prompt, the answer or the explanations', () => {
    review(RUN);

    const text = q('agent-review')!.textContent ?? '';
    expect(text).not.toContain('make it rounder');
    expect(text).not.toContain('Rounded the card corners.');
    expect(text).not.toContain('only after you approve');
    expect(text).not.toContain('Review the changes');
    expect(q('agent-review-plan')).toBeNull();
  });

  it('approves and rejects', () => {
    const { onapprove, onreject } = review(RUN);

    q('agent-review-approve')!.click();
    q('agent-review-reject')!.click();

    expect(onapprove).toHaveBeenCalledOnce();
    expect(onreject).toHaveBeenCalledOnce();
  });

  it('keeps Ask again and Open worktree in the overflow', () => {
    const { onenter } = review(RUN);
    const more = q('agent-review-more') as HTMLDetailsElement;

    expect(more.querySelector('[data-testid="agent-review-again"]')).not.toBeNull();
    expect(more.querySelector('[data-testid="agent-review-enter"]')?.textContent).toBe('Open worktree');
    expect(q('agent-review')!.querySelector('[data-testid="working-dot"]')).toBeNull();
    q('agent-review-enter')!.click();
    expect(onenter).toHaveBeenCalledOnce();
  });

  it('asks again with a follow-up message', () => {
    const { onagain } = review(RUN);

    q('agent-review-again')!.click();
    flushSync();
    const input = q('agent-review-again-input') as HTMLInputElement;
    input.value = 'a bit less round';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    q('agent-review-again-send')!.click();

    expect(onagain).toHaveBeenCalledWith('a bit less round');
  });

  it('says No changes and offers only Ask again when the agent changed nothing', () => {
    review({ ...RUN, files: [] });

    expect(q('agent-review-empty')?.textContent).toBe('No changes');
    expect(q('agent-review-approve')).toBeNull();
    expect(q('agent-review-reject')).toBeNull();
    expect(q('agent-review-again')).not.toBeNull();
  });

  it('lists the conflicting files, applies nothing and keeps Approve off', () => {
    review({ ...RUN, status: RunStatus.Conflict, conflicts: ['src/card.css'] });

    expect(q('agent-review-conflict')?.textContent).toContain('src/card.css');
    expect((q('agent-review-approve') as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows no buttons but Stop while the agent works', () => {
    review({ ...RUN, status: RunStatus.Working, files: [], summary: '' });

    expect(q('agent-review-approve')).toBeNull();
    expect(q('agent-review-reject')?.textContent).toBe('Stop and discard');
  });

  it('blinks a working dot and offers Follow while the agent works', () => {
    const { onenter } = review({ ...RUN, status: RunStatus.Working, files: [], summary: '' });

    expect(q('agent-review')!.querySelector('[data-testid="working-dot"]')).not.toBeNull();
    expect(q('agent-review-enter')?.textContent).toBe('Follow');
    q('agent-review-enter')!.click();
    expect(onenter).toHaveBeenCalledOnce();
  });
});

describe('the Ask your agent entry in the panel', () => {
  const panel = (host = vi.fn<(m: HostMessage) => void>()) => {
    mounted = mount(AiPanel, { target: document.body, props: { context: 'Feega selection\nsource: src/Hero.tsx:1:1', tohost: host, capture: async () => null, onconnect: vi.fn() } });
    flushSync();

    return host;
  };

  beforeEach(() => {
    ai.agents = [{ id: AcpId.OpenCode, label: 'OpenCode', installed: true, install: '' } as never];
    ai.agent = AcpId.OpenCode;
    ai.state = AiState.Ready;
    ai.chat = null;
    ai.items = [];
    ai.images = true;
  });

  it('prefills the draft, notes the isolation, and sends the message as a run with the richer context', () => {
    const host = panel();

    aiRun('', [{ name: 'element.png', data: 'iVBORw0K' }], 'Feega selection\npath: Page › Hero');
    flushSync();

    expect(q('ai-run-note')?.textContent).toContain('Nothing lands until you approve');
    expect(document.querySelectorAll('[data-testid="ai-shots"] img')).toHaveLength(1);
    const input = q('ai-input') as HTMLTextAreaElement;
    input.value = 'make it rounder';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    flushSync();

    const sent = host.mock.calls.map(([m]) => m).find((m) => m.kind === ToHost.AiSend) as Extract<HostMessage, { kind: ToHost.AiSend }>;
    expect(sent).toMatchObject({ text: 'make it rounder', run: AcpId.OpenCode, context: 'Feega selection\npath: Page › Hero' });
    expect(sent.images).toHaveLength(1);
    expect(sent.chat).toBeUndefined();
    expect(ai.run).toBe(false);
  });

  it('sends an ordinary message when the run note is turned off', () => {
    const host = panel();
    aiRun('fix the heading');
    flushSync();

    q('ai-run-off')!.click();
    flushSync();
    (q('ai-input') as HTMLTextAreaElement).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    flushSync();

    expect(q('ai-run-note')).toBeNull();
    expect(host.mock.calls.map(([m]) => m).find((m) => m.kind === ToHost.AiSend && m.run !== undefined)).toBeUndefined();
  });

  it('shows the review card of the run that belongs to the open chat', () => {
    ai.chat = 'chat-1';
    panel();

    aiHeard({ kind: ToView.AgentRuns, runs: [RUN, { ...RUN, id: 'r2', chat: 'chat-2' }] });
    flushSync();

    expect(document.querySelectorAll('[data-testid="agent-review"]')).toHaveLength(1);
  });
});

describe('the Changes row of an applied agent run', () => {
  it('wears an agent badge', () => {
    const rows = [{ id: 1, at: 'src/card.css', prop: 'agent', value: 'Claude Code', scope: 'make it rounder', files: ['src/card.css'], time: 0, agent: true }, { id: 2, at: 'src/a.css:1:1', prop: 'color', value: 'red', scope: '', files: ['src/a.css'], time: 0 }];
    mounted = mount(ChangesList, { target: document.body, props: { changes: rows, onselect: vi.fn(), onopen: vi.fn(), ondiff: vi.fn(), onrevert: vi.fn(), onrevertall: vi.fn(), onscm: vi.fn(), onai: vi.fn() } });
    flushSync();

    expect(document.querySelectorAll('[data-testid="agent-badge"]')).toHaveLength(1);
  });
});
