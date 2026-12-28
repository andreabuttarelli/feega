import { describe, expect, it } from 'vitest';
import { ItemKind, type Board } from '../../../packages/boards/src/model';
import { FrameReadKind, NO_FRAME, readFrame } from './board-frame-read';

const board: Board = { id: 'music', title: 'Music', items: [{ id: 'a', kind: ItemKind.Frame, x: 0, y: 0, w: 390, h: 844, author: null, source: 'a.tsx', content: 'x', name: 'Night' }] };

describe('a board frame as a source to compare', () => {
  it('is live at its mount address', () => {
    const read = readFrame('music/a', [board], 'http://127.0.0.1:1/');

    expect(read.kind).toBe(FrameReadKind.Live);
    expect(read.kind === FrameReadKind.Live && read.url).toContain('/__feega/mount?file=.feega%2Fboards%2Fmusic%2Fa.tsx');
  });

  it('says it is gone, or that the app is off', () => {
    expect(readFrame('music/zzz', [board], 'http://x/')).toEqual({ kind: FrameReadKind.Missing, reason: NO_FRAME });
    expect(readFrame('music/a', [board], null).kind).toBe(FrameReadKind.Missing);
  });
});
