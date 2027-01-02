import { describe, expect, it } from 'vitest';
import { MAX_PICTURES } from '../cloud-chats/picture';
import { validTurns } from './turns';

const PICTURE = '50000000-0000-4000-8000-000000000001';
const user = (content: unknown) => ({ turns: [{ role: 'user', content }] });

describe('validTurns with content lists', () => {
  it('accepts text and image blocks on user turns', () => {
    const content = [
      { type: 'text', text: 'look at this' },
      { type: 'image', id: PICTURE }
    ];

    expect(validTurns(user(content))).toEqual([{ role: 'user', content }]);
  });

  it('refuses image blocks on assistant turns and unknown block fields', () => {
    expect(validTurns({ turns: [{ role: 'assistant', content: [{ type: 'image', id: PICTURE }] }] })).toBeNull();
    expect(validTurns(user([{ type: 'text', text: 'hi', extra: true }]))).toBeNull();
    expect(validTurns(user([{ type: 'image', id: PICTURE, mimeType: 'image/svg+xml' }]))).toBeNull();
    expect(validTurns(user([{ type: 'image', id: 'not-a-uuid' }]))).toBeNull();
    expect(validTurns(user([{ type: 'text', text: 'hi' }, { type: 'text', text: 'again', id: PICTURE }]))).toBeNull();
  });

  it('refuses more than four pictures in one message', () => {
    const blocks = Array.from({ length: MAX_PICTURES + 1 }, (_, at) => ({ type: 'image', id: `50000000-0000-4000-8000-${String(at + 1).padStart(12, '0')}` }));

    expect(validTurns(user(blocks))).toBeNull();
  });
});
