import { describe, expect, it } from 'vitest';
import { arrivalOf, Device, deviceOf } from './arrival';
import { Screen } from './screens';

const SCANNED = { hostId: 'scanned', keyPrint: 'print' };
const KEPT = { hostId: 'kept', keyPrint: 'print' };

describe('a phone arriving on /pair', () => {
  it('offers the app to a camera scan, signed in or not', () => {
    for (const signedIn of [true, false]) {
      expect(arrivalOf({ device: Device.Phone, scanned: SCANNED, pending: null, last: KEPT, signedIn })).toEqual({ screen: Screen.GetApp, computer: SCANNED });
    }
  });

  it('hands a computer the code to scan with the phone', () => {
    expect(arrivalOf({ device: Device.Computer, scanned: SCANNED, pending: null, last: null, signedIn: false })).toEqual({ screen: Screen.ScanWithPhone, computer: SCANNED });
  });

  it('offers the app to an iPhone with no code', () => {
    for (const signedIn of [true, false]) {
      expect(arrivalOf({ device: Device.Phone, scanned: null, pending: null, last: null, signedIn })).toEqual({ screen: Screen.GetApp, computer: null });
      expect(arrivalOf({ device: Device.Phone, scanned: null, pending: null, last: KEPT, signedIn })).toEqual({ screen: Screen.GetApp, computer: signedIn ? KEPT : null });
    }
  });

  it('tells phones from computers, iPad included', () => {
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15';

    expect(deviceOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148', 5)).toBe(Device.Phone);
    expect(deviceOf('Mozilla/5.0 (Linux; Android 15) Mobile Safari', 5)).toBe(Device.Phone);
    expect(deviceOf(mac, 5)).toBe(Device.Phone);
    expect(deviceOf(mac, 0)).toBe(Device.Computer);
    expect(deviceOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 10)).toBe(Device.Computer);
  });

  it('goes on connecting after sign-in', () => {
    expect(arrivalOf({ device: Device.Phone, scanned: null, pending: KEPT, last: null, signedIn: true })).toEqual({ screen: Screen.Busy, computer: KEPT });
  });

  it('reopens the last computer on a computer only when signed in', () => {
    expect(arrivalOf({ device: Device.Computer, scanned: null, pending: null, last: KEPT, signedIn: true })).toEqual({ screen: Screen.Busy, computer: KEPT });
    expect(arrivalOf({ device: Device.Computer, scanned: null, pending: null, last: KEPT, signedIn: false })).toBeNull();
  });
});
