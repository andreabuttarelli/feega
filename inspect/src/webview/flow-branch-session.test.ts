import { describe, expect, it } from 'vitest';
import { StepKind } from '../host/flow-record';
import { begin, finish, onImage, onQuiet, onStep } from './flow-session';

const VIEWPORT = { w: 1280, h: 800 };

function recorded(from?: { flow: string; step: number }) {
  let rec = { ...begin('/', VIEWPORT), ...(from ? { from } : {}) };
  rec = onImage(onQuiet(rec, '/').rec, 0, 'data:home');
  rec = onStep(rec, { kind: StepKind.Click, text: 'Forgot', src: 'a.svelte:1:1', rect: { x: 1, y: 2, w: 3, h: 4 }, url: '/' });
  const quiet = onQuiet(rec, '/forgot');

  return onImage(quiet.rec, quiet.capture!, 'data:forgot');
}

describe('a recording started from a fork', () => {
  it('saves the flow with where it forks from', () => {
    expect(finish(recorded({ flow: 'login', step: 1 }), 'Forgot', [])?.flow.from).toEqual({ flow: 'login', step: 1 });
  });

  it('saves a plain flow without a fork', () => {
    expect(finish(recorded(), 'Plain', [])?.flow).not.toHaveProperty('from');
  });
});
