import { describe, expect, it } from 'vitest';
import { Phase, Press, stepHold } from './phone-hold';

const run = (...steps: Parameters<typeof stepHold>[1][]) => steps.reduce((phase, step) => stepHold(phase, step), Phase.Idle);

describe('stepHold', () => {
  it('a tap never fades the sheet', () => {
    expect(run({ press: Press.Down }, { press: Press.Up })).toBe(Phase.Idle);
  });

  it('a finger still down at the timer fades the sheet', () => {
    expect(run({ press: Press.Down }, { press: Press.Timer })).toBe(Phase.Faded);
  });

  it('release brings it back', () => {
    expect(run({ press: Press.Down }, { press: Press.Timer }, { press: Press.Up })).toBe(Phase.Idle);
  });

  it('a short move before the timer is a drag, not a scroll', () => {
    expect(run({ press: Press.Down }, { press: Press.Move, dx: 30, dy: 3 })).toBe(Phase.Waiting);
    expect(run({ press: Press.Down }, { press: Press.Move, dx: 2, dy: 6 })).toBe(Phase.Waiting);
  });

  it('more than 8 px mainly vertical is a scroll: no fade, even after the timer', () => {
    expect(run({ press: Press.Down }, { press: Press.Move, dx: 2, dy: 20 })).toBe(Phase.Scrolling);
    expect(run({ press: Press.Down }, { press: Press.Move, dx: 2, dy: 20 }, { press: Press.Timer })).toBe(Phase.Scrolling);
  });

  it('a timer with no press is ignored', () => {
    expect(run({ press: Press.Timer })).toBe(Phase.Idle);
  });
});
