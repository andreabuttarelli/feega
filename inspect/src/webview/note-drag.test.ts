import { describe, expect, it } from 'vitest';
import { newNote } from '../host/flow-record';
import { Drag, dragged } from './note-drag';

const note = newNote('n', { x: 100, y: 100 });

describe('dragged', () => {
  it('moves by the pointer distance, in canvas units at the current zoom', () => {
    expect(dragged(note, Drag.Move, 50, 20, 0.5)).toMatchObject({ x: 200, y: 140 });
  });

  it('resizes from the corner, never below the minimum', () => {
    expect(dragged(note, Drag.Resize, 100, 100, 1)).toMatchObject({ w: 340, h: 260 });
    expect(dragged(note, Drag.Resize, -1000, -1000, 1)).toMatchObject({ w: 160, h: 112 });
  });
});
