import type { OnboardingStore } from '../../../inspect/src/host/onboarding';

export const replayOnboarding = async (editor: OnboardingStore, tell: () => void) => {
  await editor.reset();
  tell();
};

export const carryOnboarding = async (shell: { legacyOnboarded: () => boolean; retireOnboarded: () => void }, editor: OnboardingStore) => {
  if (!shell.legacyOnboarded()) {
    return;
  }

  await editor.markSeen();
  shell.retireOnboarded();
};
