import { describe, expect, it } from 'vitest';
import { InstallPolicy, installPolicyOf } from './install-policy';

describe('whether Feega installs missing dependencies', () => {
  it('installs by default, without asking', () => {
    expect(installPolicyOf({}, true)).toBe(InstallPolicy.Auto);
  });

  it.each(['1', 'true', 'yes'])('does not install when FEEGA_NO_INSTALL=%s', (value) => {
    expect(installPolicyOf({ FEEGA_NO_INSTALL: value }, true)).toBe(InstallPolicy.Skip);
  });

  it.each(['', '0', 'false'])('still installs when FEEGA_NO_INSTALL=%j', (value) => {
    expect(installPolicyOf({ FEEGA_NO_INSTALL: value }, true)).toBe(InstallPolicy.Auto);
  });

  it('does not install when the setting is off', () => {
    expect(installPolicyOf({}, false)).toBe(InstallPolicy.Skip);
  });
});
