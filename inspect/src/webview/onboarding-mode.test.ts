import { describe, expect, it } from 'vitest';
import { Onboarding, OnboardingMode } from '../messages';
import { holdsFixes } from './onboarding-mode';

describe('proactive fixes while onboarding', () => {
  it('start on their own with the dialog', () => {
    expect(holdsFixes(Onboarding.Pending, OnboardingMode.Dialog)).toBe(false);
  });

  it('wait for Suggest fixes in the chat', () => {
    expect(holdsFixes(Onboarding.Pending, OnboardingMode.Chat)).toBe(true);
  });

  it('are never held once onboarding is seen', () => {
    expect(holdsFixes(Onboarding.Seen, OnboardingMode.Chat)).toBe(false);
  });
});
