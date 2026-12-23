import { describe, expect, it } from 'vitest';
import { Availability, availabilityOf } from './config';

const ORG = 'org-1';
const TARBALL = '/vercel/feega-host-0.9.1-g.tgz';
const AGENT37 = { SANDBOX_ORG_IDS: ORG, SANDBOX_PROVIDER: 'agent37', AGENT37_API_KEY: 'k' };

describe('when Agent37 machines can open', () => {
  it('opens with the key and the host package of the template image', () => {
    expect(availabilityOf(ORG, { ...AGENT37, SANDBOX_HOST_PACKAGE: TARBALL })).toBe(Availability.Open);
  });

  it('does not open without a host package: the default would install an old host from npm', () => {
    expect(availabilityOf(ORG, AGENT37)).toBe(Availability.Unconfigured);
  });

  it('does not open when the host package is a version from npm', () => {
    expect(availabilityOf(ORG, { ...AGENT37, SANDBOX_HOST_PACKAGE: 'feega@0.9.1' })).toBe(Availability.Unconfigured);
  });
});
