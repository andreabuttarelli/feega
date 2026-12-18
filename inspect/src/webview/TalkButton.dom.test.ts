import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DictationState, TalkState, ToHost, ToView, type HostMessage } from '../messages';
import { TalkKind } from '../talk/timeline';
import { dictation, dictationHeard } from './dictation.svelte';
import { clearLive, liveHeard } from './live-text.svelte';
import { noteTalk, talk, talkHeard } from './talk.svelte';
import TalkButton from './TalkButton.svelte';

let mounted: ReturnType<typeof mount> | null = null;
let sent: HostMessage[] = [];

const button = () => document.querySelector('[data-testid="talk-button"]') as HTMLButtonElement | null;

const heard = (state: TalkState) => {
  talkHeard({ kind: ToView.Talk, state });
  flushSync();
};

beforeEach(() => {
  sent = [];
  Object.assign(dictation, { state: DictationState.Unavailable, text: '', level: 0, heard: 0 });
  talk.state = TalkState.Idle;
  clearLive();
  mounted = mount(TalkButton, { target: document.body, props: { tohost: (m: HostMessage) => void sent.push(m) } });
  dictationHeard({ kind: ToView.Dictation, state: DictationState.Ready });
  flushSync();
});

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

describe('the Talk button', () => {
  it('says Talk and starts a talk on click', () => {
    expect(button()?.textContent).toContain('Talk');
    button()!.click();

    expect(sent).toContainEqual({ kind: ToHost.TalkStart });
  });

  it('is hidden where dictation cannot run', () => {
    dictationHeard({ kind: ToView.Dictation, state: DictationState.Unavailable });
    flushSync();

    expect(button()).toBeNull();
  });

  it('shows a pulsing dot and a timer while it records', () => {
    heard(TalkState.Recording);

    expect(document.querySelector('[data-testid="talk-dot"]')).not.toBeNull();
    expect(document.querySelector('[data-testid="talk-timer"]')?.textContent).toBe('0:00');
  });

  it('stops with the timeline captured since the audio started', () => {
    heard(TalkState.Recording);
    noteTalk({ kind: TalkKind.Route, route: '/pricing' });
    button()!.click();

    const stop = sent.find((m) => m.kind === ToHost.TalkStop);
    expect(stop && stop.kind === ToHost.TalkStop && stop.events.map((e) => e.kind)).toEqual([TalkKind.Route]);
  });

  it('cancels on Escape and sends nothing to the Designer', () => {
    heard(TalkState.Recording);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));

    expect(sent).toContainEqual({ kind: ToHost.TalkCancel });
    expect(sent.some((m) => m.kind === ToHost.TalkStop)).toBe(false);
  });

  it('shows the words while they are spoken, grey until they are final', () => {
    heard(TalkState.Recording);
    liveHeard({ kind: ToView.Partial, text: 'make this' });
    flushSync();
    const line = () => document.querySelector('[data-testid="talk-live"]');

    expect(line()?.textContent).toBe('make this');
    expect(line()?.classList.contains('partial')).toBe(true);
  });

  it('shows nothing when no one is recording', () => {
    liveHeard({ kind: ToView.Partial, text: 'make this' });
    flushSync();

    expect(document.querySelector('[data-testid="talk-live"]')).toBeNull();
  });
});
