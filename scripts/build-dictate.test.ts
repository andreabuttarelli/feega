import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { hashOf, inputsHash, planOf } from './build-dictate.mjs';

const input = { source: '/w/dictate.swift', work: '/w', app: '/o/Feega Dictation.app' };

describe('building the dictation helper', () => {
  it('compiles one slice per Mac architecture, then joins them into one binary', () => {
    const plan = planOf(input);

    expect(plan.filter(([command]) => command === 'swiftc').map((args) => args[args.indexOf('-target') + 1])).toEqual(['arm64-apple-macos13.0', 'x86_64-apple-macos13.0']);
    expect(plan.find(([command]) => command === 'lipo')).toEqual(['lipo', '-create', join('/w', 'dictate-arm64'), join('/w', 'dictate-x64'), '-output', join(input.app, 'Contents', 'MacOS', 'dictate')]);
  });

  it('signs the whole app last, ad hoc by default', () => {
    expect(planOf(input).at(-1)).toEqual(['codesign', '--force', '-s', '-', '/o/Feega Dictation.app']);
  });

  it('signs with a Developer ID and the hardened runtime when given one', () => {
    expect(planOf({ ...input, identity: 'Developer ID Application: X' }).at(-1)).toEqual(['codesign', '--force', '--timestamp', '--options', 'runtime', '-s', 'Developer ID Application: X', '/o/Feega Dictation.app']);
  });
});

describe('hashing the helper inputs', () => {
  const parts = { script: 's', plist: 'p', swift: 'w', plan: 'x' };

  it('is stable for the same contents', () => {
    expect(hashOf(parts)).toBe(hashOf({ ...parts }));
  });

  it('does not depend on key order', () => {
    expect(hashOf({ plan: 'x', swift: 'w', plist: 'p', script: 's' })).toBe(hashOf(parts));
  });

  it.each(Object.keys(parts))('changes when %s changes', (key) => {
    expect(hashOf({ ...parts, [key]: 'other' })).not.toBe(hashOf(parts));
  });

  it('does not confuse where one input ends and the next begins', () => {
    expect(hashOf({ ...parts, script: 'sp', plist: '' })).not.toBe(hashOf({ ...parts, script: 's', plist: 'p' }));
  });

  it.skipIf(process.platform === 'win32')('is the same hash twice from the real sources', async () => {
    expect(await inputsHash()).toBe(await inputsHash());
  });
});
