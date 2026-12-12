import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiState, ToHost } from '../messages';
import AiPanel from './AiPanel.svelte';
import { ai, aiDraft } from './ai-state.svelte';
import FlowsEmpty from './FlowsEmpty.svelte';
import type { AcpAgent } from '../host/ai/acp-agents';
import { FLOWS_ASK_LABEL, FLOWS_EMPTY_TITLE, FLOWS_PROMPT, hintShown } from './flows-ask';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  ai.draft = null;
  ai.agent = null;
  ai.agents = [];
  ai.state = AiState.Idle;
});

const agent = (id: string, label: string, installed = true) => ({ id, label, installed, install: '', adapter: false }) as AcpAgent;

const mountHint = (props: Partial<{ onask: (prompt: string) => void; ondismiss: () => void }> = {}) => {
  mounted = mount(FlowsEmpty, { target: document.body, props: { onask: () => undefined, ondismiss: () => undefined, ...props } });
  flushSync();
};

const logoOf = () => document.querySelector('[data-testid="flows-empty-logo"]') as HTMLElement | null;

describe('the hint of an empty Flows view', () => {
  it('floats at the top centre of the canvas', () => {
    mountHint();

    const hint = document.querySelector('[data-testid="flows-empty"]') as HTMLElement;
    expect(hint.dataset.place).toBe('top-center');
    expect(hint.textContent).toContain(FLOWS_EMPTY_TITLE);
  });

  it('offers the prompt as one button', () => {
    mountHint();

    expect(document.querySelector('[data-testid="flows-empty-ask"]')?.textContent).toBe(FLOWS_ASK_LABEL);
  });

  it('hands the prompt over when the button is clicked', () => {
    const onask = vi.fn();
    mountHint({ onask });

    (document.querySelector('[data-testid="flows-empty-ask"]') as HTMLElement).click();

    expect(onask).toHaveBeenCalledWith(FLOWS_PROMPT);
  });

  it('shows the logo of Claude when no agent is chosen yet', () => {
    mountHint();

    expect(logoOf()?.getAttribute('title')).toBe('Claude Code');
    expect(logoOf()?.querySelector('svg')).not.toBeNull();
  });

  it('shows the logo of the chosen agent', () => {
    ai.agents = [agent('claude', 'Claude Code'), agent('codex', 'Codex')];
    ai.agent = 'codex';
    mountHint();

    expect(logoOf()?.getAttribute('title')).toBe('Codex');
  });

  it('prefers Claude among the installed agents when none is chosen', () => {
    ai.agents = [agent('codex', 'Codex'), agent('claude', 'Claude Code')];
    mountHint();

    expect(logoOf()?.getAttribute('title')).toBe('Claude Code');
  });

  it('shows the first installed agent when Claude is missing', () => {
    ai.agents = [agent('claude', 'Claude Code', false), agent('codex', 'Codex')];
    mountHint();

    expect(logoOf()?.getAttribute('title')).toBe('Codex');
  });
});

describe('closing the hint', () => {
  it('has a close button that reports the dismissal', () => {
    const ondismiss = vi.fn();
    mountHint({ ondismiss });

    (document.querySelector('[data-testid="flows-empty-dismiss"]') as HTMLElement).click();

    expect(ondismiss).toHaveBeenCalledTimes(1);
  });
});

describe('hintShown', () => {
  it('shows only for a project with pages, no flows and no dismissal', () => {
    expect(hintShown({ flows: 0, pages: 3, dismissed: false })).toBe(true);
    expect(hintShown({ flows: 1, pages: 3, dismissed: false })).toBe(false);
    expect(hintShown({ flows: 0, pages: 0, dismissed: false })).toBe(false);
    expect(hintShown({ flows: 0, pages: 3, dismissed: true })).toBe(false);
  });
});

describe('a prompt handed to the chat', () => {
  const panel = (tohost = vi.fn()) => {
    mounted = mount(AiPanel, { target: document.body, props: { context: null, tohost, capture: async () => null } });
    flushSync();

    return tohost;
  };

  it('fills the message box of the chat', () => {
    panel();
    aiDraft(FLOWS_PROMPT);
    flushSync();

    expect((document.querySelector('[data-testid="ai-input"]') as HTMLTextAreaElement).value).toBe(FLOWS_PROMPT);
    expect(ai.draft).toBeNull();
  });

  it('is waiting in the chat that opens after it', () => {
    aiDraft(FLOWS_PROMPT);
    panel();

    expect((document.querySelector('[data-testid="ai-input"]') as HTMLTextAreaElement).value).toBe(FLOWS_PROMPT);
  });

  it('is sent by the send button as any message typed there', () => {
    ai.agent = 'claude';
    ai.state = AiState.Ready;
    const tohost = panel();
    aiDraft(FLOWS_PROMPT);
    flushSync();

    (document.querySelector('[data-testid="ai-send"]') as HTMLElement).click();

    expect(tohost).toHaveBeenCalledWith(expect.objectContaining({ kind: ToHost.AiSend, text: FLOWS_PROMPT }));
  });
});
