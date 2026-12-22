import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiState, ToHost } from '../messages';
import AiPanel from './AiPanel.svelte';
import { ai, aiDraft } from './ai-state.svelte';
import FlowsEmpty from './FlowsEmpty.svelte';
import { AGENT_FLOWS_PROMPT, FLOWS_ASK_LABEL, FLOWS_EMPTY_LINE, FLOWS_EMPTY_TITLE, FLOWS_PROMPT, hintShown } from './flows-ask';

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

const mountHint = (props: Partial<{ onask: (prompt: string) => void; onrecord: () => void }> = {}) => {
  mounted = mount(FlowsEmpty, { target: document.body, props: { onask: () => undefined, onrecord: () => undefined, ...props } });
  flushSync();
};

describe('the hint of an empty Flows view', () => {
  it('says what a flow is in one line', () => {
    mountHint();

    const hint = document.querySelector('[data-testid="flows-empty"]') as HTMLElement;
    expect(hint.textContent).toContain(FLOWS_EMPTY_TITLE);
    expect(hint.textContent).toContain(FLOWS_EMPTY_LINE);
  });

  it('records one from a quiet link', () => {
    const onrecord = vi.fn();
    mountHint({ onrecord });

    (document.querySelector('[data-testid="flows-empty-record"]') as HTMLElement).click();

    expect(onrecord).toHaveBeenCalled();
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

  it('hands the agent flows prompt over when the secondary button is clicked', () => {
    const onask = vi.fn();
    mountHint({ onask });

    (document.querySelector('[data-testid="flows-ask-agent"]') as HTMLElement).click();

    expect(onask).toHaveBeenCalledWith(AGENT_FLOWS_PROMPT);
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
