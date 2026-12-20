import { describe, expect, it } from 'vitest';
import { TARGETS } from './p2p-addon.mjs';
import { planOf } from './package-vsix.mjs';

describe('planOf', () => {
  it('makes one package per target the addon ships for', () => {
    expect(planOf([]).map((step: { target: string }) => step.target)).toEqual(Object.keys(TARGETS));
  });

  it('names each file after its target and passes it to vsce', () => {
    const step = planOf(['darwin-arm64'])[0];

    expect(step.file).toBe('feega-darwin-arm64.vsix');
    expect(step.args).toEqual(['package', '--no-dependencies', '--target', 'darwin-arm64', '-o', 'feega-darwin-arm64.vsix']);
  });

  it('forwards extra vsce arguments to every package', () => {
    const steps = planOf(['linux-x64', 'win32-x64'], ['--baseImagesUrl', 'https://example.test']);

    expect(steps.map((step: { args: string[] }) => step.args.slice(-2))).toEqual([['--baseImagesUrl', 'https://example.test'], ['--baseImagesUrl', 'https://example.test']]);
  });

  it('refuses a target the addon does not ship for', () => {
    expect(() => planOf(['freebsd-x64'])).toThrow(/freebsd-x64/);
  });

  it('ships the dictation helper in the Mac packages only', () => {
    const shipsHelper = Object.fromEntries(planOf([]).map((step: { target: string; dictation: boolean }) => [step.target, step.dictation]));

    expect(shipsHelper['darwin-arm64']).toBe(true);
    expect(shipsHelper['darwin-x64']).toBe(true);
    expect(shipsHelper['linux-x64']).toBe(false);
    expect(shipsHelper['win32-x64']).toBe(false);
  });
});
