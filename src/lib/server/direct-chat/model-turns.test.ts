import { describe, expect, it } from 'vitest';
import type { DirectTurn } from '../../../../packages/direct-answer/src';
import { toModelTurns, type PictureData } from './model-turns';

const PICTURE = (id: string) => `00000000-0000-4000-8000-${id.padStart(12, '0')}`;
const DATA: PictureData = { mimeType: 'image/png', data: 'AAAA' };

const userWith = (id: string, text = 'look'): DirectTurn => ({
  role: 'user',
  content: [
    { type: 'text', text },
    { type: 'image', id }
  ]
});
const answer: DirectTurn = { role: 'assistant', content: 'ok' };

describe('direct model turns', () => {
  it('resolves image blocks to model image blocks', async () => {
    const turns = [userWith(PICTURE('1'), 'what is this?')];
    const seen: string[] = [];
    const model = await toModelTurns(turns, async (id) => (seen.push(id), DATA));

    expect(seen).toEqual([PICTURE('1')]);
    expect(model).toEqual([
      {
        role: 'user',
        content: [
          { type: 'text', text: 'what is this?' },
          { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAAA' } }
        ]
      }
    ]);
  });

  it('keeps pictures only in the last three user messages that have them', async () => {
    const turns: DirectTurn[] = [
      userWith(PICTURE('1')),
      answer,
      userWith(PICTURE('2')),
      answer,
      userWith(PICTURE('3')),
      answer,
      userWith(PICTURE('4'))
    ];
    const seen: string[] = [];
    const model = await toModelTurns(turns, async (id) => (seen.push(id), DATA));

    expect(seen).toEqual([PICTURE('2'), PICTURE('3'), PICTURE('4')]);
    expect((model![0].content as { type: string; text?: string }[])[1]).toEqual({ type: 'text', text: '[picture]' });
    expect((model![2].content as { type: string }[])[1].type).toBe('image');
    expect(model).toHaveLength(turns.length);
  });

  it('returns null when a kept picture cannot be read', async () => {
    const model = await toModelTurns([userWith(PICTURE('1'))], async () => null);

    expect(model).toBeNull();
  });

  it('leaves text-only turns as they are', async () => {
    const turns: DirectTurn[] = [{ role: 'user', content: 'hello' }];

    expect(await toModelTurns(turns, async () => DATA)).toEqual(turns);
  });
});
