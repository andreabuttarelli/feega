import { describe, expect, it } from 'vitest';
import { HOST_PEER, type Present } from '../../../packages/share-protocol/src/frame';
import { MAX_AVATARS, avatarsOf } from './avatars';
import { colourOf } from './peers';

const person = (userId: string, name: string, role: Present['role'] = 'editor'): Present => ({ userId, name, role });

describe('avatars', () => {
  it('shows initials, a stable colour and a tooltip with the role', () => {
    const { shown } = avatarsOf([person('ada', 'Ada Lovelace'), person('bob', 'bob', 'viewer')]);

    expect(shown.map((a) => a.initials)).toEqual(['AL', 'B']);
    expect(shown[0].colour).toBe(colourOf('ada'));
    expect(shown.map((a) => a.title)).toEqual(['Ada Lovelace · Editor', 'bob · Viewer']);
  });

  it('leaves out the host', () => {
    expect(avatarsOf([person(HOST_PEER, 'Host'), person('ada', 'Ada')]).shown.map((a) => a.userId)).toEqual(['ada']);
  });

  it('counts a person once', () => {
    expect(avatarsOf([person('ada', 'Ada'), person('ada', 'Ada')]).shown).toHaveLength(1);
  });

  it('stacks up to two and counts the rest', () => {
    const many = Array.from({ length: MAX_AVATARS + 3 }, (_, i) => person(`u${i}`, `User ${i}`));

    expect(avatarsOf(many)).toMatchObject({ more: 3 });
    expect(avatarsOf(many).shown).toHaveLength(MAX_AVATARS);
  });

  it('falls back to a question mark for an empty name', () => {
    expect(avatarsOf([person('x', '  ')]).shown[0].initials).toBe('?');
  });

  it('keeps the selection a click can jump to', () => {
    expect(avatarsOf([{ ...person('ada', 'Ada'), selection: 'a.tsx:1:2' }]).shown[0].selection).toBe('a.tsx:1:2');
  });
});
