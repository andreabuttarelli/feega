import { Screen } from './screens';
import type { Computer } from './stash';

export type Arriving = { scanned: Computer | null; pending: Computer | null; last: Computer | null; signedIn: boolean };

export type Arrival = { screen: Screen.GetApp | Screen.Busy; computer: Computer };

export function arrivalOf({ scanned, pending, last, signedIn }: Arriving): Arrival | null {
  if (scanned) {
    return { screen: Screen.GetApp, computer: scanned };
  }

  const computer = pending ?? (signedIn ? last : null);

  return computer ? { screen: Screen.Busy, computer } : null;
}
