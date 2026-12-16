import { describe, expect, it } from 'vitest';
import { Onboarding } from '../../../inspect/src/messages';
import { firstLaunchWanted } from './chat-onboarding';

describe('skipping Home on the first launch', () => {
  it('is wanted on a new device when nothing was reopened', () => {
    expect(firstLaunchWanted({ seen: Onboarding.Pending, reopened: 0 })).toBe(true);
  });

  it('is not wanted once the onboarding was seen', () => {
    expect(firstLaunchWanted({ seen: Onboarding.Seen, reopened: 0 })).toBe(false);
  });

  it('is not wanted when tabs were reopened', () => {
    expect(firstLaunchWanted({ seen: Onboarding.Pending, reopened: 1 })).toBe(false);
  });
});
