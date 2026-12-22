import { describe, expect, it } from 'vitest';
import { Gate, gateOf } from './gate';

const base = { onboarded: true, signedIn: false, demo: false, paired: false };

describe('gateOf', () => {
  it('shows the carousel to someone new', () => {
    expect(gateOf({ ...base, onboarded: false })).toBe(Gate.Onboarding);
  });

  it('asks a returning visitor to connect, sign in or try the demo', () => {
    expect(gateOf(base)).toBe(Gate.Start);
  });

  it('lets a paired computer in without an account', () => {
    expect(gateOf({ ...base, paired: true })).toBe(Gate.App);
    expect(gateOf({ ...base, onboarded: false, paired: true })).toBe(Gate.App);
  });

  it('lets a signed in or demo user in', () => {
    expect(gateOf({ ...base, signedIn: true })).toBe(Gate.App);
    expect(gateOf({ ...base, demo: true })).toBe(Gate.App);
  });
});
