import { describe, expect, it } from 'vitest';
import { opensOnArrival } from './sandbox-open';

enum Arrival {
  Opens = 'opens',
  Follows = 'follows',
  Waits = 'waits'
}

const arrivalOf = (state: string | null, member: boolean): Arrival => {
  if (opensOnArrival({ state, member })) {
    return Arrival.Opens;
  }

  return member ? Arrival.Follows : Arrival.Waits;
};

describe('a member on the opening screen, whatever the machine was doing', () => {
  it.each([
    ['no machine yet or a deleted one', null, Arrival.Opens],
    ['stopped', 'stopped', Arrival.Opens],
    ['sleeping, paused to save resources', 'stopped', Arrival.Opens],
    ['deleted', 'deleted', Arrival.Opens],
    ['failed', 'failed', Arrival.Opens],
    ['running, host answering or not', 'running', Arrival.Opens],
    ['about to stop', 'warning', Arrival.Opens],
    ['being created', 'creating', Arrival.Follows],
    ['installing', 'installing', Arrival.Follows],
    ['starting', 'starting', Arrival.Follows]
  ])('%s: the page %s by itself, nobody has to press anything', (_name, state, arrival) => {
    expect(arrivalOf(state, true)).toBe(arrival);
  });

  it('never starts a machine for someone who is not a member', () => {
    for (const state of [null, 'stopped', 'failed', 'deleted']) {
      expect(arrivalOf(state, false)).toBe(Arrival.Waits);
    }
  });
});
