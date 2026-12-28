import { describe, expect, it } from 'vitest';
import { fieldCells, isPurplish, paletteOf } from './field';

const RAMP = ['#ffc22e', '#ff8a1a', '#ff5100', '#e62a10', '#a5100f'];

describe('paletteOf', () => {
  it('goes from ink to the second lightest stop of the ramp', () => {
    expect(paletteOf(RAMP)).toEqual(['#0a0a0a', '#a5100f', '#e62a10', '#ff5100', '#ff8a1a']);
  });

  it('refuses a ramp that is not five colours', () => {
    expect(() => paletteOf(['#ffffff'])).toThrow();
  });
});

describe('fieldCells', () => {
  const colors = paletteOf(RAMP);

  it('is the same picture for the same input', () => {
    const one = fieldCells({ cols: 20, rows: 30, colors, phase: 0.2 });
    const two = fieldCells({ cols: 20, rows: 30, colors, phase: 0.2 });

    expect(Array.from(one)).toEqual(Array.from(two));
  });

  it('only uses colours of the palette', () => {
    const cells = fieldCells({ cols: 24, rows: 40, colors, phase: 0.7 });

    expect(Math.max(...cells)).toBeLessThan(colors.length);
  });

  it('moves a little when the phase moves', () => {
    const one = fieldCells({ cols: 24, rows: 40, colors, phase: 0 });
    const two = fieldCells({ cols: 24, rows: 40, colors, phase: 0.5 });

    expect(Array.from(one)).not.toEqual(Array.from(two));
  });
});

describe('isPurplish', () => {
  it('flags violet and magenta', () => {
    expect(isPurplish('#7f1240')).toBe(true);
    expect(isPurplish('#8a2be2')).toBe(true);
  });

  it('lets orange, blue, green and grey through', () => {
    ['#ff5100', '#2b5cff', '#0f9d58', '#4a4b55'].forEach((hex) => expect(isPurplish(hex)).toBe(false));
  });
});
