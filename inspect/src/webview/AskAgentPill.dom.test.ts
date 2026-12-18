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

  it('has no mic where voice is not offered', () => {
    mounted = mount(AskAgentPill, { target: document.body, props: { onask: vi.fn() } });
    flushSync();

    expect(document.querySelector('[data-testid=ask-pill-mic]')).toBeNull();
  });

  it('asks with the words from the mic once they are transcribed', () => {
    const onask = vi.fn();
    const sent: HostMessage[] = [];
    dictationHeard({ kind: ToView.Dictation, state: DictationState.Ready });
    mounted = mount(AskAgentPill, { target: document.body, props: { onask, tohost: (m: HostMessage) => void sent.push(m) } });
    flushSync();

    (document.querySelector('[data-testid=ask-pill-mic]') as HTMLButtonElement).click();
    expect(sent).toContainEqual({ kind: ToHost.DictateStart });
    dictationHeard({ kind: ToView.Dictation, state: DictationState.Transcribing });
    flushSync();
    dictationHeard({ kind: ToView.Dictation, state: DictationState.Ready, text: 'make it blue', final: true });
    flushSync();

    expect(onask).toHaveBeenCalledWith('make it blue');
  });
});
