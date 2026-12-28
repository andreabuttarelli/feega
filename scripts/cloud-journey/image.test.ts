import { describe, expect, it } from 'vitest';
import { imageOf } from './image';

describe('the image the machines of a run are made from', () => {
  it('keeps the letter shorthand of the 0.9.1 templates', () => {
    expect(imageOf('k')).toEqual({ template: 'feega-base-0-9-1-k', hostPackage: '/vercel/feega-host-0.9.1-k.tgz' });
  });

  it('takes a full template name with its host tarball', () => {
    expect(imageOf('feega-base-0-12-0', '/vercel/feega-host-0.12.0.tgz')).toEqual({ template: 'feega-base-0-12-0', hostPackage: '/vercel/feega-host-0.12.0.tgz' });
  });

  it('refuses a full template name without a tarball', () => {
    expect(() => imageOf('feega-base-0-12-0')).toThrow(/JOURNEY_HOST_PACKAGE/);
  });
});
