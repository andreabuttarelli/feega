import { Onboarding, OnboardingMode } from '../messages';

export const holdsFixes = (state: Onboarding, mode: OnboardingMode): boolean => state === Onboarding.Pending && mode === OnboardingMode.Chat;
