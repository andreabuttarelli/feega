vi.hoisted(() => {
  globalThis.PointerEvent = class extends MouseEvent {} as never;
});

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DictationState, ToHost, ToView, type HostMessage } from '../messages';
import AskAgentPill from './AskAgentPill.svelte';
import { dictationHeard } from './dictation.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

describe('the Ask agent pill on the selection', () => {
  it('asks without starting a canvas pick', () => {
    const onask = vi.fn();
    const down = vi.fn();
    const outer = document.body.appendChild(document.createElement('div'));
    outer.addEventListener('pointerdown', down);
    mounted = mount(AskAgentPill, { target: outer.appendChild(document.createElement('div')), props: { onask } });
    flushSync();
    const pill = document.querySelector('[data-testid=ask-agent-pill]') as HTMLButtonElement;

    pill.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    pill.click();

    expect(pill.textContent).toContain('Ask agent');
    expect(onask).toHaveBeenCalledOnce();
    expect(down).not.toHaveBeenCalled();
  });

  it('asks with the words spoken into the mic when it stops', () => {
    const onask = vi.fn();
    const sent: HostMessage[] = [];
    mounted = mount(AskAgentPill, { target: document.body, props: { onask, tohost: (m: HostMessage) => void sent.push(m) } });
    dictationHeard({ kind: ToView.Dictation, state: DictationState.Ready, language: 'en-US' });
    flushSync();

    (document.querySelector('[data-testid=ai-mic]') as HTMLButtonElement).click();
    expect(sent).toContainEqual({ kind: ToHost.DictateStart });
    dictationHeard({ kind: ToView.Dictation, state: DictationState.Listening, text: 'make it blue', language: 'en-US' });
    flushSync();
    expect(document.querySelector('[data-testid=ask-pill-live]')?.textContent).toBe('make it blue');

    dictationHeard({ kind: ToView.Dictation, state: DictationState.Ready, language: 'en-US' });
    flushSync();

    expect(onask).toHaveBeenCalledWith('make it blue');
  });
});
