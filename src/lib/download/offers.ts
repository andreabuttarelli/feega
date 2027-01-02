export enum Device {
  Mac = 'mac',
  Windows = 'windows',
  Linux = 'linux',
  Iphone = 'iphone',
  Android = 'android',
  Unknown = 'unknown'
}

export enum Offer {
  Mac = 'mac',
  Windows = 'windows',
  Linux = 'linux',
  Iphone = 'iphone',
  Vscode = 'vscode',
  Npx = 'npx'
}

const AGENTS: readonly (readonly [Device, RegExp])[] = [
  [Device.Android, /android/i],
  [Device.Iphone, /iphone|ipad|ipod/i],
  [Device.Mac, /macintosh|mac os x/i],
  [Device.Windows, /windows/i],
  [Device.Linux, /linux|x11/i]
];

const MAIN: Record<Device, Offer | null> = {
  [Device.Mac]: Offer.Mac,
  [Device.Windows]: Offer.Windows,
  [Device.Linux]: Offer.Linux,
  [Device.Iphone]: Offer.Iphone,
  [Device.Android]: null,
  [Device.Unknown]: null
};

const PHONES: readonly Device[] = [Device.Iphone, Device.Android];

export const isPhone = (device: Device): boolean => PHONES.includes(device);

export function deviceOf(userAgent: string, touchPoints: number): Device {
  const device = AGENTS.find(([, pattern]) => pattern.test(userAgent))?.[0] ?? Device.Unknown;

  return device === Device.Mac && touchPoints > 1 ? Device.Iphone : device;
}

export function offersFor(device: Device): { main: Offer | null; rest: Offer[] } {
  const main = MAIN[device];

  return { main, rest: Object.values(Offer).filter((offer) => offer !== main) };
}
