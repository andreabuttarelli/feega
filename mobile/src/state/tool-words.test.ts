import { describe, expect, it } from 'vitest';
import { toolWords } from './tool-words';

describe('toolWords', () => {
  it('says what a known Feega tool does, as the desktop does', () => {
    expect(toolWords('feega: feega_boards')).toBe('change a board');
  });

  it('names an unknown Feega tool plainly', () => {
    expect(toolWords('feega: feega_new_thing')).toBe('Use Feega: new thing');
  });

  it('leaves other titles alone', () => {
    expect(toolWords('Bash')).toBe('Bash');
  });
});
