export type Pseudo = { css: string; tailwind: string };

export type Tag = 'button' | 'div';

export const ENABLED_STATES = new Set(['default', 'rest', 'normal', 'enabled']);

const HOVER: Pseudo = { css: ':hover', tailwind: 'hover' };
const ACTIVE: Pseudo = { css: ':active', tailwind: 'active' };
const FOCUS: Pseudo = { css: ':focus-visible', tailwind: 'focus-visible' };

export const STATE_PSEUDO: Record<string, (tag: Tag) => Pseudo> = {
  hover: () => HOVER,
  hovered: () => HOVER,
  pressed: () => ACTIVE,
  active: () => ACTIVE,
  focus: () => FOCUS,
  focused: () => FOCUS,
  disabled: (tag) => (tag === 'button' ? { css: ':disabled', tailwind: 'disabled' } : { css: '[aria-disabled="true"]', tailwind: 'aria-disabled' })
};

export const isStateName = (value: string) => ENABLED_STATES.has(value) || value in STATE_PSEUDO;
