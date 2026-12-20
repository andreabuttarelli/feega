import { describe, expect, it } from 'vitest';
import { ConnectionKind } from './connect';
import { Recovery, recoveryOf, retryDelay } from './reconnect';

describe('recoveryOf', () => {
  it('retries remote and Cloud links by itself', () => {
    expect(recoveryOf(ConnectionKind.Remote)).toBe(Recovery.Retry);
    expect(recoveryOf(ConnectionKind.Cloud)).toBe(Recovery.Retry);
  });

  it('asks for a new pairing on a LAN link', () => {
    expect(recoveryOf(ConnectionKind.Lan)).toBe(Recovery.Repair);
  });
});

describe('retryDelay', () => {
  it('doubles from one second and stops at thirty', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 20].map(retryDelay)).toEqual([1000, 2000, 4000, 8000, 16000, 30000, 30000, 30000]);
  });
});
