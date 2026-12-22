import { describe, expect, it } from 'vitest';
import { Delivery, deliveryOf } from './delivery';

const steering = { steer: async () => true, cancel: async () => undefined };
const cancelling = { cancel: async () => undefined };
const neither = {};

describe('how a message sent mid-turn reaches the agent', () => {
  it('goes into the running turn when the agent takes steering', () => {
    expect(deliveryOf(steering)).toBe(Delivery.Steer);
  });

  it('interrupts at the next step when the agent can only be cancelled', () => {
    expect(deliveryOf(cancelling)).toBe(Delivery.Interrupt);
  });

  it('waits for the turn to end when the agent can neither steer nor cancel', () => {
    expect(deliveryOf(neither)).toBe(Delivery.AfterTurn);
  });

  it('waits for the turn to end when there is no session yet', () => {
    expect(deliveryOf(null)).toBe(Delivery.AfterTurn);
  });
});
