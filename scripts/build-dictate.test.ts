import { describe, expect, it } from 'vitest';
import { planOf } from './build-dictate.mjs';

const input = { source: '/w/dictate.swift', work: '/w', app: '/o/Feega Dictation.app' };

describe('building the dictation helper', () => {
  it('compiles one slice per Mac architecture, then joins them into one binary', () => {
    const plan = planOf(input);

    expect(plan.filter(([command]) => command === 'swiftc').map((args) => args[args.indexOf('-target') + 1])).toEqual(['arm64-apple-macos13.0', 'x86_64-apple-macos13.0']);
    expect(plan.find(([command]) => command === 'lipo')).toEqual(['lipo', '-create', '/w/dictate-arm64', '/w/dictate-x64', '-output', '/o/Feega Dictation.app/Contents/MacOS/dictate']);
  });

  it('signs the whole app last, ad hoc by default', () => {
    expect(planOf(input).at(-1)).toEqual(['codesign', '--force', '-s', '-', '/o/Feega Dictation.app']);
  });

  it('signs with a Developer ID and the hardened runtime when given one', () => {
    expect(planOf({ ...input, identity: 'Developer ID Application: X' }).at(-1)).toEqual(['codesign', '--force', '--timestamp', '--options', 'runtime', '-s', 'Developer ID Application: X', '/o/Feega Dictation.app']);
  });
});
