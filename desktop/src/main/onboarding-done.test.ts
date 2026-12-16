import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fileOnboardingStore } from '../../../inspect/src/host/onboarding';
import { Onboarding } from '../../../inspect/src/messages';
import { finishOnboarding } from './onboarding-done';

describe('finishOnboarding', () => {
  it("chi finisce l'onboarding della desktop app non lo rivede nell'editor", async () => {
    const path = join(mkdtempSync(join(tmpdir(), 'onb-')), 'onboarding.json');
    const editor = fileOnboardingStore(path);
    let shellDone = false;

    await finishOnboarding({ finishOnboarding: () => void (shellDone = true) }, editor);

    expect(shellDone).toBe(true);
    expect(await editor.read()).toBe(Onboarding.Seen);
  });
});
