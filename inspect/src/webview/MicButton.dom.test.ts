import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DictationState, TalkState, ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { dictation, dictationHeard } from './dictation.svelte';
import { clearLive } from './live-text.svelte';
import MicButton from './MicButton.svelte';
import { talk } from './talk.svelte';
import TalkButton from './TalkButton.svelte';
import { closeVoiceOffer, voiceOfferHeard } from './voice-offer.svelte';

const OFFER: ViewMessage = {
  kind: ToView.VoiceOffer,
  downloads: [{ what: 'French and German speech', source: 'huggingface.co', bytes: 32_274_593 }]
};

const mounted: ReturnType<typeof mount>[] = [];
let sent: HostMessage[] = [];

beforeEach(() => {
  sent = [];
  Object.assign(dictation, { state: DictationState.Unavailable, text: '', level: 0, heard: 0, notice: '', percent: null });
  closeVoiceOffer();
  talk.state = TalkState.Idle;
  clearLive();
  dictationHeard({ kind: ToView.Dictation, state: DictationState.Ready });
});

afterEach(() => {
  while (mounted.length > 0) {
    unmount(mounted.pop()!);
  }
  document.body.innerHTML = '';
});

function mountInto(tag: string) {
  const host = document.createElement('div');
  host.dataset.slot = tag;
  document.body.appendChild(host);

  return host;
}

describe('the voice download offer on MicButton', () => {
  it('shows the card only next to the button that was pressed', () => {
    const firstSlot = mountInto('mic-1');
    const secondSlot = mountInto('mic-2');
    const talkSlot = mountInto('talk');
    const tohost = (m: HostMessage) => void sent.push(m);

    mounted.push(mount(MicButton, { target: firstSlot, props: { text: '', tohost } }));
    mounted.push(mount(MicButton, { target: secondSlot, props: { text: '', tohost } }));
    mounted.push(mount(TalkButton, { target: talkSlot, props: { tohost, ask: (m: HostMessage) => (sent.push(m), Promise.resolve({} as never)) } }));
    flushSync();

    (firstSlot.querySelector('[data-testid="ai-mic"]') as HTMLButtonElement).click();
    voiceOfferHeard(OFFER);
    flushSync();

    expect(firstSlot.querySelector('[data-testid="voice-consent"]')?.textContent).toContain('Voice needs a one-time download');
    expect(secondSlot.querySelector('[data-testid="voice-consent"]')).toBeNull();
    expect(talkSlot.querySelector('[data-testid="voice-consent"]')).toBeNull();
  });

  it('sends VoiceAccept on Download and VoiceDecline on Cancel from MicButton', () => {
    const slot = mountInto('mic');
    mounted.push(mount(MicButton, { target: slot, props: { text: '', tohost: (m: HostMessage) => void sent.push(m) } }));
    flushSync();

    (slot.querySelector('[data-testid="ai-mic"]') as HTMLButtonElement).click();
    voiceOfferHeard(OFFER);
    flushSync();
    (slot.querySelector('[data-testid="voice-consent-cancel"]') as HTMLButtonElement).click();
    flushSync();

    expect(sent).toContainEqual({ kind: ToHost.VoiceDecline });
    expect(slot.querySelector('[data-testid="voice-consent"]')).toBeNull();

    (slot.querySelector('[data-testid="ai-mic"]') as HTMLButtonElement).click();
    voiceOfferHeard(OFFER);
    flushSync();
    (slot.querySelector('[data-testid="voice-consent-download"]') as HTMLButtonElement).click();
    flushSync();

    expect(sent).toContainEqual({ kind: ToHost.VoiceAccept });
    expect(slot.querySelector('[data-testid="voice-consent"]')).toBeNull();
  });
});
