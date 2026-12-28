import { describe, expect, it } from 'vitest';
import { isPurplish } from './field';
import { Decision } from './kind-rules';
import { StageAct, TINT_FULL_PX, TINT_MAX, projectPalette, stageAct, tintOfDrag } from './stage';

const press = (key: string, extra: Partial<Parameters<typeof stageAct>[0]> = {}) => stageAct({ key, meta: false, ctrl: false, alt: false, editing: false, ...extra }, { asking: false });

describe('tintOfDrag', () => {
  it('turns orange to the right and blue to the left', () => {
    expect(tintOfDrag(TINT_FULL_PX)).toEqual({ yes: TINT_MAX, no: 0 });
    expect(tintOfDrag(-TINT_FULL_PX * 2)).toEqual({ yes: 0, no: TINT_MAX });
    expect(tintOfDrag(0)).toEqual({ yes: 0, no: 0 });
  });
});

describe('projectPalette', () => {
  it('is stable for a project and never purple', () => {
    expect(projectPalette('feega-site')).toEqual(projectPalette('feega-site'));
    Array.from({ length: 60 }, (_, at) => projectPalette(`project-${at}`)).forEach((colors) => expect(colors.some(isPurplish)).toBe(false));
  });
});

describe('stageAct', () => {
  it('maps the arrows, space, Enter and Esc', () => {
    expect(press('ArrowRight')).toBe(Decision.Yes);
    expect(press('ArrowLeft')).toBe(Decision.No);
    expect(press(' ')).toBe(StageAct.HoldNow);
    expect(press('Enter')).toBe(StageAct.Details);
    expect(press('Escape')).toBe(StageAct.Close);
  });

  it('confirms with Enter while a yes is being asked twice', () => {
    expect(stageAct({ key: 'Enter', meta: false, ctrl: false, alt: false, editing: false }, { asking: true })).toBe(StageAct.Confirm);
  });

  it('stays quiet while typing', () => {
    expect(press(' ', { editing: true })).toBeNull();
    expect(press('ArrowRight', { editing: true })).toBeNull();
  });
});
