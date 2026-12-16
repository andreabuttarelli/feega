import { Onboarding, OnboardingMode } from '../../../inspect/src/messages';

type FirstLaunch = { mode: OnboardingMode; seen: Onboarding; reopened: number };

export const shellOnboarded = (stored: boolean, mode: OnboardingMode): boolean => mode === OnboardingMode.Chat || stored;

export const firstLaunchWanted = ({ mode, seen, reopened }: FirstLaunch): boolean => mode === OnboardingMode.Chat && seen === Onboarding.Pending && reopened === 0;
