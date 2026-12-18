import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DictationState, ToHost, ToView, type HostMessage } from '../messages';
import { dictation, dictationHeard } from './dictation.svelte';
import Harness from './MicHarness.test.svelte';

let mounted: ReturnType<typeof mount> | null = null;
let sent: HostMessage[] = [];

const heard = (state: DictationState, rest: { text?: string; final?: boolean; level?: number } = {}) => {
  dictationHeard({ kind: ToView.Dictation, state, language: 'en-US', ...rest });
  flushSync();
};

const open = (start = '') => {
  mounted = mount(Harness, { target: document.body, props: { tohost: (m: HostMessage) => void sent.push(m), start } });
  flushSync();
};

const mic = () => document.querySelector('[data-testid="ai-mic"]') as HTMLButtonElement | null;
const input = () => document.querySelector('[data-testid="ai-input"]') as HTMLTextAreaElement;
const notice = () => document.querySelector('[data-testid="ai-mic-notice"]')?.textContent ?? null;

beforeEach(() => {
  sent = [];
  Object.assign(dictation, { state: DictationState.Unavailable, text: '', level: 0, heard: 0, language: '' });
});

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

describe('the mic button', () => {
  it('asks the host whether dictation works here, and stays hidden until it says so', () => {
    open();
    expect(sent).toEqual([{ kind: ToHost.DictateProbe }]);
    expect(mic()).toBeNull();
    heard(DictationState.Ready);
    expect(mic()).not.toBeNull();
  });

  it('says in its tooltip that dictation runs on the computer', () => {
    open();
    heard(DictationState.Ready);
    expect(mic()!.title).toBe('Dictation runs on your computer');
  });

  it('a click starts, the next click stops', () => {
    open();
    heard(DictationState.Ready);
    mic()!.click();
    heard(DictationState.Listening);
    mic()!.click();
    expect(sent.slice(1)).toEqual([{ kind: ToHost.DictateStart }, { kind: ToHost.DictateStop }]);
    expect(mic()!.getAttribute('aria-pressed')).toBe('true');
    expect(notice()).toBe('Listening…');
  });

  it('Esc stops while listening and does nothing otherwise', () => {
    open();
    heard(DictationState.Ready);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(sent.slice(1)).toEqual([]);
    mic()!.click();
    heard(DictationState.Listening);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(sent.at(-1)).toEqual({ kind: ToHost.DictateStop });
  });

  it('streams the words into the input after what was already typed', () => {
    open('make the title');
    heard(DictationState.Ready);
    mic()!.click();
    heard(DictationState.Listening, { text: 'più', final: false });
    heard(DictationState.Listening, { text: 'più grande', final: false });
    expect(input().value).toBe('make the title più grande');
    heard(DictationState.Listening, { text: 'più grande', final: true });
    heard(DictationState.Ready);
    expect(input().value).toBe('make the title più grande');
  });

  it('the user can edit afterwards without the old transcript coming back', () => {
    open();
    heard(DictationState.Ready);
    mic()!.click();
    heard(DictationState.Listening, { text: 'ciao', final: true });
    heard(DictationState.Ready);
    input().value = 'ciao mondo';
    input().dispatchEvent(new Event('input'));
    flushSync();
    heard(DictationState.Ready);
    expect(input().value).toBe('ciao mondo');
  });

  it('explains a denied permission inline', () => {
    open();
    heard(DictationState.Denied);
    expect(notice()).toContain('System Settings');
    expect(mic()).not.toBeNull();
  });

  it('shows the preparing state on first use', () => {
    open();
    heard(DictationState.Ready);
    mic()!.click();
    heard(DictationState.Preparing);
    expect(notice()).toBe('Preparing dictation…');
  });

  it('shows the language and switches it from the mic', () => {
    open();
    heard(DictationState.Ready, { language: 'it-IT' });
    const chip = document.querySelector('[data-testid="ai-mic-language"]') as HTMLSelectElement;
    expect(chip.value).toBe('it-IT');
    expect(document.querySelector('[data-testid="ai-mic-language-label"]')?.textContent).toBe('IT');

    chip.value = 'fr-FR';
    chip.dispatchEvent(new Event('change', { bubbles: true }));

    expect(sent).toContainEqual({ kind: ToHost.DictateLanguage, language: 'fr-FR' });
  });
});
