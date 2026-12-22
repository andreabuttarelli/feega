import { describe, expect, it } from 'vitest';
import { changeLine } from './change-line';

describe('the line that says what a card changes', () => {
  it('counts files and lines', () => {
    expect(changeLine({ files: 3, added: 14, removed: 2 })).toEqual({ files: '3 files', added: '+14', removed: '−2' });
  });

  it('says one file in the singular', () => {
    expect(changeLine({ files: 1, added: 1, removed: 0 }).files).toBe('1 file');
  });

  it('leaves out the lines the computer did not count', () => {
    expect(changeLine({ files: 2, added: null, removed: null })).toEqual({ files: '2 files', added: null, removed: null });
  });

  it('leaves out a side with no lines', () => {
    expect(changeLine({ files: 1, added: 5, removed: 0 })).toEqual({ files: '1 file', added: '+5', removed: null });
  });

  it('says nothing for a card that changes no file', () => {
    expect(changeLine({ files: 0, added: null, removed: null })).toEqual({ files: null, added: null, removed: null });
  });
});
