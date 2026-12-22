import { describe, expect, it } from 'vitest';
import type { Pick } from '../messages';
import { pickOfText } from './board-text-edit';

const thirdChip = { source: { file: 'src/App.jsx', line: 58, col: 13 }, instanceIndex: 2 } as Pick;

describe('the pick behind a typed text', () => {
  it('is kept when the page names the same element, so a loop item knows its position', () => {
    expect(pickOfText(thirdChip, 'src/App.jsx:58:13')?.instanceIndex).toBe(2);
  });

  it('is dropped when the page names another element', () => {
    expect(pickOfText(thirdChip, 'src/App.jsx:27:7')).toBeNull();
  });
});
