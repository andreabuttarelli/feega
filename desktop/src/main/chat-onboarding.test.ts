import { describe, expect, it } from 'vitest';
import { Onboarding, OnboardingMode } from '../../../inspect/src/messages';
import { firstLaunchWanted, shellOnboarded } from './chat-onboarding';

describe('the desktop Home with the chat onboarding', () => {
  it('never shows the welcome steps', () => {
    expect(shellOnboarded(false, OnboardingMode.Chat)).toBe(true);
  });

  it('keeps the welcome steps with the dialog flow', () => {
    expect(shellOnboarded(false, OnboardingMode.Dialog)).toBe(false);
    expect(shellOnboarded(true, OnboardingMode.Dialog)).toBe(true);
  });
});

describe('skipping Home on the first launch', () => {
  it('is wanted on a new device when nothing was reopened', () => {
    expect(firstLaunchWanted({ mode: OnboardingMode.Chat, seen: Onboarding.Pending, reopened: 0 })).toBe(true);
  });

  it('is not wanted once the onboarding was seen', () => {
    expect(firstLaunchWanted({ mode: OnboardingMode.Chat, seen: Onboarding.Seen, reopened: 0 })).toBe(false);
  });

  it('is not wanted when tabs were reopened', () => {
    expect(firstLaunchWanted({ mode: OnboardingMode.Chat, seen: Onboarding.Pending, reopened: 1 })).toBe(false);
  });

  it('is not wanted with the dialog flow', () => {
    expect(firstLaunchWanted({ mode: OnboardingMode.Dialog, seen: Onboarding.Pending, reopened: 0 })).toBe(false);
  });
});
