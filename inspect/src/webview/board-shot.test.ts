import { afterEach, describe, expect, it, vi } from 'vitest';
import { ItemKind, type Board } from '../../../packages/boards/src/model';
import { NOT_LOOKED } from '../agents/canvas-shot';
import { boardShot } from './board-shot';

const board = { id: 'b', title: 'Studio', items: [{ id: 'f', kind: ItemKind.Frame, x: 0, y: 0, w: 100, h: 100, author: null, content: '' }] } as unknown as Board;

afterEach(() => vi.unstubAllGlobals());

describe('a board picture', () => {
  it('is not sent empty when no frame could be drawn', async () => {
    const context = { fillRect: () => undefined, setTransform: () => undefined };
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => context, toDataURL: () => 'data:image/png;base64,blank' }) });

    expect(await boardShot(board, null, async () => null)).toEqual({ png: null, note: NOT_LOOKED });
  });
});
