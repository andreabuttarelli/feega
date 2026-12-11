import { resizeNote, type Note } from '../host/flow-record';

export enum Drag {
  Move = 'move',
  Resize = 'resize'
}

export function dragged(note: Note, mode: Drag, dx: number, dy: number, scale: number): Note {
  const ox = dx / scale;
  const oy = dy / scale;

  return mode === Drag.Move ? { ...note, x: note.x + ox, y: note.y + oy } : resizeNote(note, note.w + ox, note.h + oy);
}
