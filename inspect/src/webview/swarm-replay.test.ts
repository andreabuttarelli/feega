import { describe, expect, it } from 'vitest';
import { LOCATE, replayOf } from './swarm-replay';
import { Act, type Step } from './swarm-scenario';

const step = (extra: Partial<Step>): Step => ({ act: Act.Click, route: '/', target: { text: 'Pricing', at: { x: 0, y: 0 } }, ...extra });

describe('replayOf', () => {
  it('turns each act into the step the page bridge understands', () => {
    expect(replayOf(step({ act: Act.Click }))).toEqual({ kind: 'click', src: null, text: 'Pricing' });
    expect(replayOf(step({ act: Act.Hover }))).toEqual({ kind: 'hover', src: null, text: 'Pricing' });
    expect(replayOf(step({ act: Act.Type, value: 'a@b.co' }))).toEqual({ kind: 'input', src: null, text: 'Pricing', value: 'a@b.co' });
    expect(replayOf(step({ act: Act.Scroll, by: 500 }))).toEqual({ kind: 'scroll', src: null, text: 'Pricing', by: 500 });
  });

  it('asks only where an element is for a locate', () => {
    expect(LOCATE('Email')).toEqual({ kind: 'locate', src: null, text: 'Email' });
  });
});

describe('moveStep', () => {
  it('maps each move of a pilot to a replay step on the page', async () => {
    const { moveStep } = await import('./swarm-replay');
    const { ActionKind } = await import('../swarm/types');

    expect(moveStep({ kind: ActionKind.Click, ref: 'e1' })).toEqual({ kind: 'click', src: null, ref: 'e1' });
    expect(moveStep({ kind: ActionKind.Type, ref: 'e2', text: 'a' })).toEqual({ kind: 'input', src: null, ref: 'e2', value: 'a' });
    expect(moveStep({ kind: ActionKind.Scroll, dy: 300 })).toEqual({ kind: 'scroll', src: null, by: 300 });
    expect(moveStep({ kind: ActionKind.Go, url: '/signup' })).toEqual({ kind: 'go', url: '/signup' });
  });
});
