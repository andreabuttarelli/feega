import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiState, ToHost } from '../messages';
import AiPanel from './AiPanel.svelte';
import { ai, aiDraft } from './ai-state.svelte';
import FlowsEmpty from './FlowsEmpty.svelte';
import { FLOWS_PROMPT, hintShown } from './flows-ask';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  ai.draft = null;
  ai.agent = null;
  ai.state = AiState.Idle;
});

describe('the hint of an empty Flows view', () => {
  it('says there are no flows and offers the prompt as one button', () => {
    mounted = mount(FlowsEmpty, { target: document.body, props: { onask: () => undefined, ondismiss: () => undefined } });
    flushSync();

    expect(document.querySelector('[data-testid="flows-empty"]')?.textContent).toContain('No flows yet');
    expect(document.querySelector('[data-testid="flows-empty-ask"]')?.textContent).toBe(FLOWS_PROMPT);
  });

  it('hands the prompt over when the button is clicked', () => {
    const onask = vi.fn();
    mounted = mount(FlowsEmpty, { target: document.body, props: { onask, ondismiss: () => undefined } });
    flushSync();

    (document.querySelector('[data-testid="flows-empty-ask"]') as HTMLElement).click();

    expect(onask).toHaveBeenCalledWith(FLOWS_PROMPT);
  });
});

describe('closing the hint', () => {
  it('has a close button that reports the dismissal', () => {
    const ondismiss = vi.fn();
    mounted = mount(FlowsEmpty, { target: document.body, props: { onask: () => undefined, ondismiss } });
    flushSync();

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
