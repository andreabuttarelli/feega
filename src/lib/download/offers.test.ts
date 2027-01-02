import { describe, expect, it } from 'vitest';
import { Device, Offer, deviceOf, offersFor } from './offers';

const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15';
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36';
const LINUX = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Mobile Safari/537.36';

describe('the app offered for a device', () => {
  it.each([
    [MAC, 0, Device.Mac, Offer.Mac],
    [WINDOWS, 0, Device.Windows, Offer.Windows],
    [LINUX, 0, Device.Linux, Offer.Linux],
    [IPHONE, 5, Device.Iphone, Offer.Iphone],
    [MAC, 5, Device.Iphone, Offer.Iphone],
    [ANDROID, 5, Device.Android, null],
    ['SomethingElse/1.0', 0, Device.Unknown, null]
  ])('puts the right one first for %s with %i touch points', (agent, touch, device, main) => {
    expect(deviceOf(agent, touch)).toBe(device);
    expect(offersFor(device).main).toBe(main);
  });

  it('lists every other app under it, once', () => {
    const { main, rest } = offersFor(Device.Windows);

    expect([main, ...rest].sort()).toEqual(Object.values(Offer).sort());
  });

  it('lists every app when none fits the device', () => {
    expect(offersFor(Device.Android).rest).toEqual(Object.values(Offer));
  });
});
