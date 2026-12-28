import { describe, expect, it } from 'vitest';
import { arrivalOf } from './arrival';
import { Screen } from './screens';

const SCANNED = { hostId: 'scanned', keyPrint: 'print' };
const KEPT = { hostId: 'kept', keyPrint: 'print' };

describe('a phone arriving on /pair', () => {
  it('offers the app to a camera scan, signed in or not', () => {
    for (const signedIn of [true, false]) {
      expect(arrivalOf({ scanned: SCANNED, pending: null, last: KEPT, signedIn })).toEqual({ screen: Screen.GetApp, computer: SCANNED });
    }
  });

  it('goes on connecting after sign-in', () => {
    expect(arrivalOf({ scanned: null, pending: KEPT, last: null, signedIn: true })).toEqual({ screen: Screen.Busy, computer: KEPT });
  });

  it('reopens the last computer only when signed in', () => {
    expect(arrivalOf({ scanned: null, pending: null, last: KEPT, signedIn: true })).toEqual({ screen: Screen.Busy, computer: KEPT });
    expect(arrivalOf({ scanned: null, pending: null, last: KEPT, signedIn: false })).toBeNull();
  });
});
