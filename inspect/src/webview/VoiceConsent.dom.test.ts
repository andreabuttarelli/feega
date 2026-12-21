import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { VoiceDownload } from '../messages';
import VoiceConsent from './VoiceConsent.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const MODEL: VoiceDownload = { what: 'Whisper model', source: 'huggingface.co', bytes: 488_000_000 };
const ENGINE: VoiceDownload = { what: 'Voice engine', source: 'npm packages @fugood/whisper.node', bytes: 62_700_000 };

const card = (downloads: VoiceDownload[]) => {
  const calls = { onaccept: vi.fn(), ondecline: vi.fn() };
  mounted = mount(VoiceConsent, { target: document.body, props: { downloads, ...calls } });
  flushSync();

  return calls;
};

const id = (name: string) => document.querySelector(`[data-testid="${name}"]`) as HTMLButtonElement | null;

describe('the voice download card', () => {
  it('says what is downloaded, how big and from where, for every download', () => {
    card([ENGINE, MODEL]);

    const text = id('voice-consent')!.textContent ?? '';
    expect(text).toContain('Whisper model');
    expect(text).toContain('488 MB');
    expect(text).toContain('huggingface.co');
    expect(text).toContain('Voice engine');
    expect(text).toContain('63 MB');
    expect(text).toContain('npm packages @fugood/whisper.node');
  });

  it('downloads when Download is clicked', () => {
    const { onaccept, ondecline } = card([MODEL]);

    id('voice-consent-download')!.click();

    expect(onaccept).toHaveBeenCalledOnce();
    expect(ondecline).not.toHaveBeenCalled();
  });

  it('downloads nothing when Cancel is clicked', () => {
    const { onaccept, ondecline } = card([MODEL]);

    id('voice-consent-cancel')!.click();

    expect(ondecline).toHaveBeenCalledOnce();
    expect(onaccept).not.toHaveBeenCalled();
  });

  it('is not shown when there is nothing to download', () => {
    card([]);

    expect(id('voice-consent')).toBeNull();
  });
});
