import { Screen } from './screens';
import type { Computer } from './stash';

export enum Device {
  Phone = 'phone',
  Computer = 'computer'
}

const PHONE_AGENT = /iPhone|iPad|iPod|Android|Mobile/;
const IPAD_AS_MAC = /Macintosh/;

export function deviceOf(userAgent: string, touchPoints: number): Device {
  const touchMac = IPAD_AS_MAC.test(userAgent) && touchPoints > 1;

  return PHONE_AGENT.test(userAgent) || touchMac ? Device.Phone : Device.Computer;
}

const SCANNED_SCREEN = { [Device.Phone]: Screen.GetApp, [Device.Computer]: Screen.ScanWithPhone } as const;

export type Arriving = { device: Device; scanned: Computer | null; pending: Computer | null; last: Computer | null; signedIn: boolean };

export type Arrival = { screen: Screen.GetApp | Screen.ScanWithPhone | Screen.Busy; computer: Computer | null };

export function arrivalOf({ device, scanned, pending, last, signedIn }: Arriving): Arrival | null {
  if (scanned) {
    return { screen: SCANNED_SCREEN[device], computer: scanned };
  }

  if (pending) {
    return { screen: Screen.Busy, computer: pending };
  }

  if (device === Device.Phone) {
    return { screen: Screen.GetApp, computer: signedIn ? last : null };
  }

  const computer = signedIn ? last : null;

  return computer ? { screen: Screen.Busy, computer } : null;
}
