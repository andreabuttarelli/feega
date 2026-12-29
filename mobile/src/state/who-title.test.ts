import { describe, expect, it } from 'vitest';
import { modeTitle } from './who';

describe('modeTitle', () => {
  it('names the mode after its agent, like the desktop', () => {
    expect(modeTitle('Claude Code')).toBe('Claude Code mode');
  });

  it('falls back to Agent', () => {
    expect(modeTitle('')).toBe('Agent mode');
  });
});
