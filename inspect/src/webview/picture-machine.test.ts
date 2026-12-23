import { describe, expect, it } from 'vitest';
import { enoughCores, saving } from './picture-machine';

describe('which machines take a project picture', () => {
  it('leaves out a machine with four cores or fewer', () => {
    expect(enoughCores(4)).toBe(false);
    expect(enoughCores(undefined)).toBe(false);
    expect(enoughCores(8)).toBe(true);
  });

  it('leaves out a machine that asks to save data', () => {
    expect(saving({ saveData: true })).toBe(true);
    expect(saving({})).toBe(false);
  });
});
