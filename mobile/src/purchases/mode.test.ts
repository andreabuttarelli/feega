import { describe, expect, it } from 'vitest';
import { PurchaseMode, purchaseModeOf } from './mode';

const KEYS = { ios: 'appl_x', android: 'goog_x', test: 'test_x' };

describe('purchaseModeOf', () => {
  it('uses the iOS key on an iPhone build', () => {
    expect(purchaseModeOf({ os: 'ios', expoGo: false, keys: KEYS })).toEqual({ mode: PurchaseMode.Store, key: 'appl_x' });
  });

  it('uses the Android key on an Android build', () => {
    expect(purchaseModeOf({ os: 'android', expoGo: false, keys: KEYS })).toEqual({ mode: PurchaseMode.Store, key: 'goog_x' });
  });

  it('runs in preview with the Test Store key inside Expo Go, never a platform key', () => {
    expect(purchaseModeOf({ os: 'ios', expoGo: true, keys: KEYS })).toEqual({ mode: PurchaseMode.Preview, key: 'test_x' });
  });

  it('skips purchases inside Expo Go when there is no Test Store key', () => {
    expect(purchaseModeOf({ os: 'ios', expoGo: true, keys: { ios: 'appl_x' } })).toEqual({ mode: PurchaseMode.Unavailable, key: null });
  });

  it('skips purchases on the web', () => {
    expect(purchaseModeOf({ os: 'web', expoGo: false, keys: KEYS })).toEqual({ mode: PurchaseMode.Unavailable, key: null });
  });

  it('skips purchases when the platform key is not set', () => {
    expect(purchaseModeOf({ os: 'android', expoGo: false, keys: { ios: 'appl_x' } })).toEqual({ mode: PurchaseMode.Unavailable, key: null });
  });

  it('treats an empty key as not set', () => {
    expect(purchaseModeOf({ os: 'ios', expoGo: false, keys: { ios: '  ' } }).mode).toBe(PurchaseMode.Unavailable);
  });
});
