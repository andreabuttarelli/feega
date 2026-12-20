const STEEPNESS = 14;

export const ramp = (from: number, speed = 8): string => `clamp(0, calc((var(--p) - ${from}) * ${speed}), 1)`;

export const reveal = (from: number, span: number): string => `clamp(0, calc((var(--p) - ${from}) / ${span}), 1)`;

export const window_ = (from: number, to: number): string =>
  `calc(clamp(0, calc((var(--p) - ${from}) * ${STEEPNESS}), 1) * clamp(0, calc((${to} - var(--p)) * ${STEEPNESS}), 1))`;
