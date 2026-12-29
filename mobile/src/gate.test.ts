import { describe, expect, it } from 'vitest';
import { Gate, gateOf, landingOf } from './gate';

const base = { onboarded: true, signedIn: false, paired: false, machines: 0, recovering: false };

describe('gateOf', () => {
  it('asks someone new to sign in before anything else', () => {
    expect(gateOf({ ...base, onboarded: false })).toBe(Gate.Start);
  });

  it('shows the first run once, after sign in', () => {
    expect(gateOf({ ...base, onboarded: false, signedIn: true })).toBe(Gate.Onboarding);
    expect(gateOf({ ...base, signedIn: true })).toBe(Gate.App);
  });

  it('asks a returning visitor to connect or sign in', () => {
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

  it('opens the app for a signed in person with no machine', () => {
    expect(gateOf({ ...base, signedIn: true })).toBe(Gate.App);
  });

  it('asks for the new password before anything else', () => {
    expect(gateOf({ ...base, signedIn: true, machines: 1, recovering: true })).toBe(Gate.NewPassword);
  });

});

describe('landingOf', () => {
  it('sends each gate to its first screen', () => {
    expect(landingOf(Gate.Onboarding)).toBe('/onboarding');
    expect(landingOf(Gate.Start)).toBe('/login');
    expect(landingOf(Gate.App)).toBe('/');
  });
});
