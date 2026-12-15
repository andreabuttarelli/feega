import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fileOnboardingStore } from '../../../inspect/src/host/onboarding';
import { Onboarding } from '../../../inspect/src/messages';
import { carryOnboarding, replayOnboarding } from './onboarding-replay';

const freshStore = () => fileOnboardingStore(join(mkdtempSync(join(tmpdir(), 'onb-')), 'onboarding.json'));

describe('replayOnboarding', () => {
  it('resets the editor onboarding and tells the open editors', async () => {
    const editor = freshStore();
    await editor.markSeen();
    let told = 0;

    await replayOnboarding(editor, () => void (told += 1));

    expect(await editor.read()).toBe(Onboarding.Pending);
    expect(told).toBe(1);
  });
});

describe('carryOnboarding', () => {
  it('an install that finished the old shell onboarding does not see the new one', async () => {
    const editor = freshStore();
    let retired = false;

    await carryOnboarding({ legacyOnboarded: () => true, retireOnboarded: () => void (retired = true) }, editor);

    expect(await editor.read()).toBe(Onboarding.Seen);
    expect(retired).toBe(true);
  });

  it('a fresh install is left pending', async () => {
    const editor = freshStore();

    await carryOnboarding({ legacyOnboarded: () => false, retireOnboarded: () => undefined }, editor);

    expect(await editor.read()).toBe(Onboarding.Pending);
  });
});
