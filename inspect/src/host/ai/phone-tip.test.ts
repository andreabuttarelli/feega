import { describe, expect, it, vi } from 'vitest';
import { IPHONE_APP_LINK } from '../../../../packages/share-protocol/src/phone-link';
import { PhoneState } from '../phone-port';
import { PHONE_TIP, PhonePairing, phonePairing, phoneTip, phoneTipOf } from './phone-tip';

const DEVICE = { id: 'd1', name: 'iPhone', lastUsedAt: null };
const CLOUD_DEVICE = { id: 'c1', platform: 'ios', lastSeenAt: '2026-12-28T10:00:00Z' };

describe('phonePairing', () => {
  it('is paired when a phone is in the local pairing book and skips cloud', async () => {
    const cloudDevices = vi.fn(async () => []);

    expect(await phonePairing({ localPaired: () => true, cloudDevices })).toBe(PhonePairing.Paired);
    expect(cloudDevices).not.toHaveBeenCalled();
  });

  it('is paired when the live phone port lists a phone and skips cloud', async () => {
    const cloudDevices = vi.fn(async () => []);
    const phone = { list: async () => ({ state: PhoneState.Ready, phones: [DEVICE] }) };

    expect(await phonePairing({ localPaired: () => false, phone, cloudDevices })).toBe(PhonePairing.Paired);
    expect(cloudDevices).not.toHaveBeenCalled();
  });

  it('is paired when Feega Cloud knows a registered mobile device', async () => {
    const phone = { list: async () => ({ state: PhoneState.Ready, phones: [] }) };

    expect(await phonePairing({ localPaired: () => false, phone, cloudDevices: async () => [CLOUD_DEVICE] })).toBe(PhonePairing.Paired);
  });

  it('is none only when neither direct pairing nor Feega Cloud has a phone', async () => {
    const phone = { list: async () => ({ state: PhoneState.Ready, phones: [] }) };

    expect(await phonePairing({ localPaired: () => false, phone, cloudDevices: async () => [] })).toBe(PhonePairing.None);
    expect(await phonePairing({ localPaired: () => false, cloudDevices: async () => [] })).toBe(PhonePairing.None);
  });

  it('is unknown when signed out, offline, or the check fails', async () => {
    expect(await phonePairing({ localPaired: () => false })).toBe(PhonePairing.Unknown);
    expect(await phonePairing({ localPaired: () => false, cloudDevices: async () => Promise.reject(new Error('offline')) })).toBe(PhonePairing.Unknown);
    expect(await phonePairing({ localPaired: () => false, cloudDevices: () => { throw new Error('signed out'); } })).toBe(PhonePairing.Unknown);
    expect(await phonePairing({ localPaired: () => false, phone: { list: async () => ({ state: PhoneState.SignIn, phones: [] }) }, cloudDevices: async () => [] })).toBe(PhonePairing.Unknown);
    expect(await phonePairing({ localPaired: () => false, phone: { list: async () => ({ state: PhoneState.Unavailable, phones: [] }) }, cloudDevices: async () => [] })).toBe(PhonePairing.Unknown);
    expect(await phonePairing({ localPaired: () => false, phone: { list: async () => Promise.reject(new Error('down')) }, cloudDevices: async () => [] })).toBe(PhonePairing.Unknown);
    expect(await phonePairing({ localPaired: () => { throw new Error('unreadable'); }, cloudDevices: async () => [] })).toBe(PhonePairing.Unknown);
  });

  it('is unknown when Feega Cloud does not answer within the timeout', async () => {
    const never = new Promise<unknown[]>(() => undefined);

    expect(await phonePairing({ localPaired: () => false, cloudDevices: () => never, timeoutMs: 20 })).toBe(PhonePairing.Unknown);
  });
});

describe('phoneTip', () => {
  it('returns the tip line only when no phone is paired', async () => {
    expect(phoneTipOf(PhonePairing.Paired)).toBeNull();
    expect(phoneTipOf(PhonePairing.Unknown)).toBeNull();
    expect(phoneTipOf(PhonePairing.None)).toBe(PHONE_TIP);
    expect(await phoneTip({ localPaired: () => false, cloudDevices: async () => [] })).toBe(PHONE_TIP);
    expect(await phoneTip({ localPaired: () => true, cloudDevices: async () => [] })).toBeNull();
    expect(await phoneTip({ localPaired: () => false })).toBeNull();
  });

  it('uses the real iPhone link and instructs once-per-chat with shared memory', () => {
    expect(PHONE_TIP).toContain(IPHONE_APP_LINK);
    expect(PHONE_TIP).toContain('feega_memory');
    expect(PHONE_TIP).toContain('once in this chat');
    expect(PHONE_TIP).not.toContain('\n');
  });
});
