import { describe, expect, it } from 'vitest';
import { DRAG_COMMIT_PX, KeyAct, WHEEL_COMMIT_PX, WHEEL_IDLE_MS, WHEEL_START, actOfKey, decisionOfRelease, pullOf, wheelStep } from './gesture';
import { Decision } from './kind-rules';

const press = (key: string, over = {}) => ({ key, meta: false, ctrl: false, alt: false, editing: false, ...over });

describe('drag', () => {
  it('does nothing under the threshold, however it was thrown', () => {
    expect(decisionOfRelease(DRAG_COMMIT_PX - 1, 0)).toBeNull();
    expect(decisionOfRelease(0, -(DRAG_COMMIT_PX - 1))).toBeNull();
  });

  it('maps each side to a decision past the threshold', () => {
    expect(decisionOfRelease(DRAG_COMMIT_PX, 0)).toBe(Decision.Yes);
    expect(decisionOfRelease(-DRAG_COMMIT_PX, 0)).toBe(Decision.No);
    expect(decisionOfRelease(0, -DRAG_COMMIT_PX)).toBe(Decision.Change);
    expect(decisionOfRelease(0, DRAG_COMMIT_PX)).toBe(Decision.Later);
  });

  it('ignores a diagonal that is not clearly one side', () => {
    expect(decisionOfRelease(DRAG_COMMIT_PX, DRAG_COMMIT_PX)).toBeNull();
  });

  it('resists: the card moves less than the finger', () => {
    const pull = pullOf(100, 0);

    expect(pull.x).toBeLessThan(100);
    expect(pull.progress).toBeCloseTo(100 / DRAG_COMMIT_PX);
  });
});

describe('keys', () => {
  it('maps arrows, undo, confirm and cancel', () => {
    expect(actOfKey(press('ArrowRight'))).toBe(Decision.Yes);
    expect(actOfKey(press('ArrowLeft'))).toBe(Decision.No);
    expect(actOfKey(press('ArrowUp'))).toBe(Decision.Change);
    expect(actOfKey(press('ArrowDown'))).toBe(Decision.Later);
    expect(actOfKey(press('z'))).toBe(KeyAct.Undo);
    expect(actOfKey(press('Enter'))).toBe(KeyAct.Confirm);
    expect(actOfKey(press('Escape'))).toBe(KeyAct.Cancel);
  });

  it('stays silent while the person types', () => {
    expect(actOfKey(press('ArrowRight', { editing: true }))).toBeNull();
    expect(actOfKey(press('z', { editing: true }))).toBeNull();
  });

  it('leaves shortcuts with modifiers to the editor', () => {
    expect(actOfKey(press('ArrowRight', { meta: true }))).toBeNull();
    expect(actOfKey(press('Enter', { ctrl: true }))).toBeNull();
  });
});

describe('trackpad swipe', () => {
  it('commits only after enough travel in one burst', () => {
    let wheel = WHEEL_START;
    const first = wheelStep(wheel, -100, 0, 0);
    wheel = first.wheel;
    const second = wheelStep(wheel, -100, 0, 20);
    wheel = second.wheel;
    const third = wheelStep(wheel, -100, 0, 40);

    expect(first.decision).toBeNull();
    expect(second.decision).toBeNull();
    expect(third.decision).toBe(Decision.Yes);
  });

  it('forgets a burst that went quiet', () => {
    const a = wheelStep(WHEEL_START, -(WHEEL_COMMIT_PX - 10), 0, 0);
    const b = wheelStep(a.wheel, -(WHEEL_COMMIT_PX - 10), 0, WHEEL_IDLE_MS + 1);

    expect(b.decision).toBeNull();
  });
});
