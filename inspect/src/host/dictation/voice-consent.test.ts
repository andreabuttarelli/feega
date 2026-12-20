import { describe, expect, it } from 'vitest';
import { DictationState, ToView, type ViewMessage } from '../../messages';
import { twoClickConsent } from './voice-machine';

const QUESTION = 'Talk needs a one-time download: the Whisper model from huggingface.co (about 488 MB). Download now?';

describe('the consent for the voice download', () => {
  it('says what is downloaded and waits for a second click', async () => {
    const posted: ViewMessage[] = [];
    const consent = twoClickConsent((message) => posted.push(message));

    expect(await consent(QUESTION)).toBe(false);
    expect(posted).toEqual([{ kind: ToView.Dictation, state: DictationState.NeedsSetup, notice: expect.stringContaining('huggingface.co') }]);
    expect(posted[0]).toMatchObject({ notice: expect.stringContaining('Click Talk again') });
  });

  it('agrees on the second click, and asks again after that', async () => {
    const consent = twoClickConsent(() => undefined);

    expect(await consent(QUESTION)).toBe(false);
    expect(await consent(QUESTION)).toBe(true);
    expect(await consent(QUESTION)).toBe(false);
  });

  it('asks again when what is downloaded changed in between', async () => {
    const consent = twoClickConsent(() => undefined);

    await consent(QUESTION);

    expect(await consent(`${QUESTION} More.`)).toBe(false);
  });
});
