import { describe, expect, it } from 'vitest';
import { ChatPlace, readAddress, writeAddress, type ChatAddress } from './index';

const ADDRESSES: ChatAddress[] = [
  { place: ChatPlace.Here, project: 'ab12', chat: 'c-1' },
  { place: ChatPlace.Computer, computer: 'studio-mini', project: 'ab12', chat: 'c-1' },
  { place: ChatPlace.Cloud, project: 'ab12', chat: 'c-1' }
];

describe('a chat address', () => {
  it('reads back what it wrote, wherever the chat is', () => {
    expect(ADDRESSES.map((each) => readAddress(writeAddress(each)))).toEqual(ADDRESSES);
  });

  it('is not read from an agent slug or from anything incomplete', () => {
    const wrong = ['copy-editor', 'chat:', 'chat:here/ab12', 'chat:here//c-1', 'chat:computer/ab12/c-1', 'chat:mars/ab12/c-1', 'chat:here/ab12/c-1/more', 'chat:here/ab12/../c'];

    expect(wrong.map(readAddress)).toEqual(wrong.map(() => null));
  });
});
