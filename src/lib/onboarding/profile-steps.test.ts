import { describe, expect, it } from 'vitest';
import { ProfileStep, stepsFor } from './profile-steps';

describe('the profile steps', () => {
  it('include the team size when it applies', () => {
    expect(stepsFor(true)).toEqual([ProfileStep.Role, ProfileStep.Setting, ProfileStep.Team, ProfileStep.Found]);
  });

  it('leave the team size out when it does not apply', () => {
    expect(stepsFor(false)).toEqual([ProfileStep.Role, ProfileStep.Setting, ProfileStep.Found]);
  });
});
