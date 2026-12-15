import { describe, expect, it } from 'vitest';
import { editorHidden } from './overlay';

const closed = { settings: false };

describe('editorHidden', () => {
  it('leaves the editor alone when nothing is open', () => {
    expect(editorHidden(closed)).toBe(false);
  });

  it('hides the editor under settings only', () => {
    expect(editorHidden({ ...closed, settings: true })).toBe(true);
  });
});
