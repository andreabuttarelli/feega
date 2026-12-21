import { describe, expect, it } from 'vitest';
import { Delivery, deliveryOf } from './delivery';

const session = (steers: boolean) => ({ steer: steers ? async () => true : undefined });

describe('how a message sent mid-turn reaches the agent', () => {
  it('goes into the running turn when the agent takes steering', () => {
    expect(deliveryOf(session(true))).toBe(Delivery.Steer);
  });

  it('waits for the turn to end when the agent does not', () => {
    expect(deliveryOf(session(false))).toBe(Delivery.AfterTurn);
  });

  it('waits for the turn to end when there is no session yet', () => {
    expect(deliveryOf(null)).toBe(Delivery.AfterTurn);
  });
});
