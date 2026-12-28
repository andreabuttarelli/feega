import { describe, expect, it } from 'vitest';
import { undoOwner, UndoOwner } from './field-draft';

describe('cmd+z in a panel field', () => {
  it('leaves uncommitted typing to the field, not to the files', () => {
    expect(undoOwner({ typing: true, inPanel: true, drafting: true })).toBe(UndoOwner.Field);
    expect(undoOwner({ typing: true, inPanel: true, drafting: false })).toBe(UndoOwner.Files);
    expect(undoOwner({ typing: true, inPanel: false, drafting: false })).toBe(UndoOwner.Field);
    expect(undoOwner({ typing: false, inPanel: false, drafting: false })).toBe(UndoOwner.Files);
  });
});
