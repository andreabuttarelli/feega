import { describe, expect, it } from 'vitest';
import { fromAgent37, idempotencyOf, isJourneyBox, towardsAgent37 } from './namespace';

const created = { name: 'fs-abc', metadata: { app: 'feega-sandbox', org: 'o1', project: 'p1' }, template: 'feega-base-0-9-1-g' };

describe('the journey namespace on the Agent37 account', () => {
  it('never lets a machine of the product keep the fs- name or the product tag', () => {
    expect(towardsAgent37(created)).toEqual({ name: 'fj-abc', metadata: { app: 'feega-journey', org: 'o1', project: 'p1' }, template: 'feega-base-0-9-1-g' });
  });

  it('shows the product its own names again', () => {
    expect(fromAgent37({ data: [{ id: 'x', name: 'fj-abc', metadata: { app: 'feega-journey' } }] })).toEqual({ data: [{ id: 'x', name: 'fs-abc', metadata: { app: 'feega-sandbox' } }] });
  });

  it('leaves a machine of the owner alone: it never matches the journey tag', () => {
    expect(isJourneyBox({ metadata: { app: 'feega-sandbox' } })).toBe(false);
    expect(isJourneyBox({ metadata: null })).toBe(false);
    expect(isJourneyBox({ metadata: { app: 'feega-journey' } })).toBe(true);
  });

  it('moves the idempotency key with the name', () => {
    expect(idempotencyOf('fs-abc-b')).toBe('fj-abc-b');
  });
});
