import type { OnboardingStore } from '../../../inspect/src/host/onboarding';

export const finishOnboarding = (shell: { finishOnboarding: () => void }, editor: OnboardingStore) => {
  shell.finishOnboarding();

  return editor.markSeen();
};
