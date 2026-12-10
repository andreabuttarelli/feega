import { describe, expect, it } from 'vitest';
import { BLUR_GRACE_MS, typingGuard } from './typing-guard';

const body = { tagName: 'BODY' };
const input = { tagName: 'INPUT' };

function guarded() {
  let t = 1000;
  return { guard: typingGuard(() => t), tick: (ms: number) => (t += ms) };
}

describe('single-key shortcuts while typing', () => {
  it('are blocked in an input', () => {
    expect(guarded().guard.blocks({ target: input, pickerOpen: false, modified: false })).toBe(true);
  });

  it('are blocked while the colour picker is open, even with no focused field', () => {
    expect(guarded().guard.blocks({ target: body, pickerOpen: true, modified: false })).toBe(true);
  });

  it('are blocked right after a field blurs', () => {
    const { guard, tick } = guarded();
    guard.blurred();
    tick(BLUR_GRACE_MS - 1);

    expect(guard.blocks({ target: body, pickerOpen: false, modified: false })).toBe(true);
  });

  it('run again once the grace passes', () => {
    const { guard, tick } = guarded();
    guard.blurred();
    tick(BLUR_GRACE_MS);

    expect(guard.blocks({ target: body, pickerOpen: false, modified: false })).toBe(false);
  });

  it('a modified key such as undo is not delayed by a blur', () => {
    const { guard } = guarded();
    guard.blurred();

    expect(guard.blocks({ target: body, pickerOpen: false, modified: true })).toBe(false);
  });
});
