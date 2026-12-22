import { describe, expect, it } from 'vitest';
import { Gate, gateOf, landingOf } from './gate';

const base = { onboarded: true, signedIn: false, demo: false, paired: false, machines: 0, recovering: false };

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

  it('goes straight to a saved machine', () => {
    expect(gateOf({ ...base, machines: 1 })).toBe(Gate.App);
    expect(gateOf({ ...base, signedIn: true, machines: 2 })).toBe(Gate.App);
  });

  it('asks a signed in person with no machine where they work', () => {
    expect(gateOf({ ...base, signedIn: true })).toBe(Gate.Pick);
  });

  it('asks for the new password before anything else', () => {
    expect(gateOf({ ...base, signedIn: true, machines: 1, recovering: true })).toBe(Gate.NewPassword);
  });

  it('lets a demo user in', () => {
    expect(gateOf({ ...base, demo: true })).toBe(Gate.App);
    expect(gateOf({ ...base, demo: true, signedIn: true })).toBe(Gate.App);
  });
});

describe('landingOf', () => {
  it('sends each gate to its first screen', () => {
    expect(landingOf(Gate.Onboarding)).toBe('/onboarding');
    expect(landingOf(Gate.Start)).toBe('/login');
    expect(landingOf(Gate.Pick)).toBe('/connect');
    expect(landingOf(Gate.App)).toBe('/');
  });
});
