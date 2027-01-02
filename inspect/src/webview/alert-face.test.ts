import { describe, expect, it } from 'vitest';
import { DEFAULT_FEEGO, identitiesOf } from '../../../packages/faces/src';
import { alertLook, facesOnce } from './alert-face';

const chats = [
  { id: 'a', title: 'One', createdAt: 1 },
  { id: 'b', title: 'Two', createdAt: 2 },
  { id: 'kid', parent: 'a', title: 'Check', createdAt: 3 }
];
const look = { face: 'happy', color: '#ff5100', shape: 'ball' } as never;

describe('whose face goes on a notification', () => {
  it('is the one the chat shows', () => {
    expect(alertLook(chats, 'b', DEFAULT_FEEGO)).toEqual(identitiesOf(chats.slice(0, 2), DEFAULT_FEEGO).get('b')!.face);
  });

  it('is the one the chat wears', () => {
    expect(alertLook(chats, 'b', DEFAULT_FEEGO, look)).toEqual(look);
  });

  it('is none for a background agent without a face, or an unknown chat', () => {
    expect([alertLook(chats, 'kid', DEFAULT_FEEGO), alertLook(chats, 'gone', DEFAULT_FEEGO)]).toEqual([null, null]);
  });

  it('is drawn once per face', async () => {
    let drawn = 0;
    const draw = facesOnce(async () => `png-${++drawn}`);

    expect([await draw(look), await draw({ ...(look as object) } as never), await draw(DEFAULT_FEEGO)]).toEqual(['png-1', 'png-1', 'png-2']);
  });

  it('is drawn again after a failure', async () => {
    let tries = 0;
    const draw = facesOnce(async () => (tries++ ? 'png' : Promise.reject(new Error('no canvas'))));

    await expect(draw(look)).rejects.toThrow();
    expect(await draw(look)).toBe('png');
  });
});
