import { BRIDGE_READY, LOCATION } from '../messages';
import { describe, expect, it } from 'vitest';
import { ARRIVAL_CAP_MS, ARRIVAL_GRACE_MS, arrivalWait, isArrival, isArrivalMessage } from './flow-driver';

describe('arrivalWait', () => {
  it('gives a slow server a full minute to deliver the page the next step expects', () => {
    expect(arrivalWait('/report', '/form')).toBe(ARRIVAL_CAP_MS);
    expect(ARRIVAL_CAP_MS).toBeGreaterThanOrEqual(60000);
  });

  it('waits only a moment when the page is already the expected one', () => {
    expect(arrivalWait('/report', '/report')).toBe(ARRIVAL_GRACE_MS);
  });

  it('waits only a moment when no page is expected next', () => {
    expect(arrivalWait(undefined, '/form')).toBe(ARRIVAL_GRACE_MS);
  });
});

describe('isArrival', () => {
  it('ignores the page that is being left announcing itself again', () => {
    expect(isArrival('/form', '/form')).toBe(false);
  });

  it('takes a different page', () => {
    expect(isArrival('/report', '/form')).toBe(true);
  });

  it('takes any page when nothing is being left', () => {
    expect(isArrival('/form', undefined)).toBe(true);
  });
});

describe('isArrivalMessage', () => {
  it('counts a page load and a client-side navigation as arriving', () => {
    expect(isArrivalMessage(BRIDGE_READY)).toBe(true);
    expect(isArrivalMessage(LOCATION)).toBe(true);
  });

  it('ignores every other message', () => {
    expect(isArrivalMessage('feega:height')).toBe(false);
  });
});
