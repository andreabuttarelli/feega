import { describe, expect, it } from 'vitest';
import { deployedVersionOf, hostPackageOf, versionOfTarball } from './host-package';

const DEPLOYED = '0.9.1';

describe('the host package a sandbox installs', () => {
  it('is the deployed version when nothing is pinned', () => {
    expect(hostPackageOf(undefined, DEPLOYED)).toBe('feega@0.9.1');
    expect(hostPackageOf('', DEPLOYED)).toBe('feega@0.9.1');
  });

  it('moves a pin older than the deployed version up to it, so a forgotten pin cannot age silently', () => {
    expect(hostPackageOf('feega@0.6.6', DEPLOYED)).toBe('feega@0.9.1');
    expect(hostPackageOf('feega@0.9.0', DEPLOYED)).toBe('feega@0.9.1');
  });

  it('keeps a pin that is the deployed version or newer', () => {
    expect(hostPackageOf('feega@0.9.1', DEPLOYED)).toBe('feega@0.9.1');
    expect(hostPackageOf('feega@0.10.0', DEPLOYED)).toBe('feega@0.10.0');
    expect(hostPackageOf('feega@1.0.0', DEPLOYED)).toBe('feega@1.0.0');
  });

  it('compares versions as numbers, not as text', () => {
    expect(hostPackageOf('feega@0.9.10', '0.9.9')).toBe('feega@0.9.10');
    expect(hostPackageOf('feega@0.9.9', '0.9.10')).toBe('feega@0.9.10');
  });

  it('leaves an explicit tarball on the machine image alone, whatever the deployed version', () => {
    expect(hostPackageOf('/vercel/feega-host-0.9.1-b.tgz', '0.9.9')).toBe('/vercel/feega-host-0.9.1-b.tgz');
  });

  it('replaces a floating tag and anything that is not a version with the deployed version', () => {
    expect(hostPackageOf('feega@latest', DEPLOYED)).toBe('feega@0.9.1');
    expect(hostPackageOf('not a package', DEPLOYED)).toBe('feega@0.9.1');
  });
});

describe('the deployed version', () => {
  it('is the newest heading in the changelog', () => {
    expect(deployedVersionOf('# Changelog\n\n## 0.9.1\n\n### Editing\n\n## 0.9.0\n')).toBe('0.9.1');
  });

  it('is read from the real changelog', async () => {
    const { deployedVersion } = await import('./host-package');

    expect(deployedVersion()).toMatch(/^\d+\.\d+\.\d+$/);
  });
});

describe('the version of an image tarball path', () => {
  it('reads the version without a suffix', () => {
    expect(versionOfTarball('/vercel/feega-host-0.12.0.tgz')).toBe('0.12.0');
  });

  it('reads the version when the path carries a suffix', () => {
    expect(versionOfTarball('/vercel/feega-host-0.12.0-b.tgz')).toBe('0.12.0');
    expect(versionOfTarball('/vercel/feega-host-0.12.0-rc.1.tgz')).toBe('0.12.0');
  });

  it('returns null when the path does not match the strict pattern', () => {
    expect(versionOfTarball('/vercel/other-0.12.0.tgz')).toBeNull();
    expect(versionOfTarball('/tmp/feega-host-0.12.0.tgz')).toBeNull();
    expect(versionOfTarball('/vercel/feega-host-0.12.tgz')).toBeNull();
    expect(versionOfTarball('/vercel/feega-host-0.12.0-.tgz')).toBeNull();
    expect(versionOfTarball('/vercel/feega-host-0.12.0;rm.tgz')).toBeNull();
    expect(versionOfTarball('/vercel/feega-host-0.12.0.tar.gz')).toBeNull();
    expect(versionOfTarball('feega@0.12.0')).toBeNull();
    expect(versionOfTarball('')).toBeNull();
  });
});
