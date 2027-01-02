import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DictationState, TalkState, ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { TalkKind } from '../talk/timeline';
import { dictation, dictationHeard } from './dictation.svelte';
import { closeVoiceOffer, voiceOfferHeard } from './voice-offer.svelte';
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
  closeVoiceOffer();
  talk.state = TalkState.Idle;
  clearLive();
  mounted = mount(TalkButton, { target: document.body, props: { tohost: (m: HostMessage) => void sent.push(m), ask: (m: HostMessage) => (sent.push(m), Promise.resolve({} as never)) } });
  dictationHeard({ kind: ToView.Dictation, state: DictationState.Ready });
  flushSync();
});

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

describe('the voice download offer', () => {
  const OFFER: ViewMessage = { kind: ToView.VoiceOffer, downloads: [{ what: 'Whisper model', source: 'huggingface.co', bytes: 488_000_000 }] };
  const id = (name: string) => document.querySelector(`[data-testid="${name}"]`) as HTMLButtonElement | null;

  it('shows the card next to the button when the host offers a download', () => {
    voiceOfferHeard(OFFER);
    flushSync();

    expect(id('voice-consent')?.textContent).toContain('Voice needs a one-time download');
    expect(id('voice-consent')?.textContent).toContain('huggingface.co');
  });

  it('asks the host to download on Download, and closes the card', () => {
    voiceOfferHeard(OFFER);
    flushSync();

    id('voice-consent-download')!.click();
    flushSync();

    expect(sent).toContainEqual({ kind: ToHost.VoiceAccept });
    expect(id('voice-consent')).toBeNull();
  });

  it('closes the card and tells the host VoiceDecline on Cancel', () => {
    voiceOfferHeard(OFFER);
    flushSync();

    id('voice-consent-cancel')!.click();
    flushSync();

    expect(sent).not.toContainEqual({ kind: ToHost.VoiceAccept });
    expect(sent).toContainEqual({ kind: ToHost.VoiceDecline });
    expect(id('voice-consent')).toBeNull();
  });

  it('closes the card when the setup starts', () => {
    voiceOfferHeard(OFFER);
    flushSync();

    dictationHeard({ kind: ToView.Dictation, state: DictationState.SettingUp });
    flushSync();

    expect(id('voice-consent')).toBeNull();
  });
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

  it('stays visible and asks the host to set voice up when it is not ready', () => {
    dictationHeard({ kind: ToView.Dictation, state: DictationState.NeedsSetup });
    flushSync();
    button()!.click();

    expect(button()?.textContent).toContain('Talk');
    expect(sent).toContainEqual({ kind: ToHost.TalkStart });
  });

  it('says what stops setup, in a notice', () => {
    dictationHeard({ kind: ToView.Dictation, state: DictationState.NeedsSetup, notice: 'Run xcode-select --install' });
    flushSync();

    expect(document.querySelector('[data-testid="talk-notice"]')?.textContent).toBe('Run xcode-select --install');
  });

  it('shows the setup progress on the button and ignores clicks meanwhile', () => {
    dictationHeard({ kind: ToView.Dictation, state: DictationState.SettingUp, notice: 'Downloading the voice model', percent: 42 });
    flushSync();
    button()!.click();

    expect(button()?.textContent).toContain('Setting up 42%');
    expect(document.querySelector('[data-testid="talk-notice"]')?.textContent).toBe('Downloading the voice model');
    expect(sent).toEqual([{ kind: ToHost.DictateProbe }]);
  });

  it('drops the notice once voice is ready', () => {
    dictationHeard({ kind: ToView.Dictation, state: DictationState.NeedsSetup, notice: 'Run xcode-select --install' });
    dictationHeard({ kind: ToView.Dictation, state: DictationState.Ready });
    flushSync();

    expect(document.querySelector('[data-testid="talk-notice"]')).toBeNull();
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

describe('the error notice', () => {
  const notice = () => document.querySelector('[data-testid="talk-notice"]') as HTMLElement | null;
  const SHOWN_MS = 5000;

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('goes away by itself after a few seconds', () => {
    heard(TalkState.Unheard);
    expect(notice()).not.toBeNull();
    vi.advanceTimersByTime(SHOWN_MS + 1);
    flushSync();

    expect(notice()).toBeNull();
  });

  it('goes away when clicked', () => {
    heard(TalkState.Unheard);
    notice()!.click();
    flushSync();

    expect(notice()).toBeNull();
  });

  it('goes away when a new talk starts', () => {
    heard(TalkState.Unheard);
    button()!.click();
    flushSync();

    expect(notice()).toBeNull();
  });

  it('stays while the pointer is over it, then goes after the pause', () => {
    heard(TalkState.Unheard);
    notice()!.dispatchEvent(new MouseEvent('mouseenter'));
    flushSync();
    vi.advanceTimersByTime(SHOWN_MS * 3);
    flushSync();
    expect(notice()).not.toBeNull();

    notice()!.dispatchEvent(new MouseEvent('mouseleave'));
    flushSync();
    vi.advanceTimersByTime(SHOWN_MS + 1);
    flushSync();

    expect(notice()).toBeNull();
  });

  it('shows again for the next failure', () => {
    heard(TalkState.Unheard);
    notice()!.click();
    flushSync();
    heard(TalkState.Idle);
    heard(TalkState.Failed);

    expect(notice()).not.toBeNull();
  });
});
