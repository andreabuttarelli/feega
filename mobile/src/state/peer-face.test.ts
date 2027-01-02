import { describe, expect, it } from 'vitest';
import { lookForChat } from '../../../packages/faces/src';
import { peerLookOf } from './peer-face';

const look = { shape: 'hexagon', color: '#ff5100', face: 'wink' };

describe('the face of an agent inside a chat', () => {
  it('takes the face the message carries first', () => {
    expect(peerLookOf({ face: look, chat: 'c1' }, { face: lookForChat('c1') })).toEqual(look);
  });

  it('falls back to the face of the chat in the list, by id or address', () => {
    expect(peerLookOf({ chat: 'c1' }, { face: look })).toEqual(look);
    expect(peerLookOf({ address: 'chat:here/shop/c1' }, { face: look })).toEqual(look);
  });

  it('resolves an old message from its chat id and keeps the seed', () => {
    expect(peerLookOf({ chat: 'c1' }, null)).toEqual(lookForChat('c1'));
    expect(peerLookOf({ address: 'chat:here/shop/c1' }, null)).toEqual(lookForChat('c1'));
    expect(peerLookOf({}, null)).toBeNull();
  });
});
