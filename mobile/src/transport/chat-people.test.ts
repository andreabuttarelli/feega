import { describe, expect, it } from 'vitest';
import { identityOf, lookForChat, nameOf } from '../../../packages/faces/src';
import { peopleIn } from './chat-people';

const chats = [
  { id: 'a', title: 'One', createdAt: 1, cwd: '/w/shop' },
  { id: 'b', title: 'Two', createdAt: 2, cwd: '/w/shop' },
  { id: 'away:k:c', title: 'Three', createdAt: 3, cwd: '/w/blog' }
];
const shop = chats.slice(0, 2);

describe('who each chat is on the phone', () => {
  it('gives two chats of a project two people', () => {
    const [one, two] = peopleIn(chats);

    expect(one.persona).not.toBe(two.persona);
    expect(one.face).not.toEqual(two.face);
    expect(one.face).toEqual(lookForChat('a'));
    expect(two.face).toEqual(lookForChat('b'));
  });

  it('gives a chat the name and face the computer shows', () => {
    const two = peopleIn(chats)[1];

    expect(two.persona).toBe(nameOf(shop, 'b'));
    expect(two.face).toEqual(identityOf(shop, 'b')!.face);
  });

  it('keeps what the computer sends', () => {
    const face = { shape: 'circle', color: '#ff5100', face: 'wink' };

    expect(peopleIn([{ ...chats[0], face, name: 'Beatrice' }])[0]).toMatchObject({ persona: 'Beatrice', face });
  });

  it('reads another project chat by its own id', () => {
    expect(peopleIn(chats)[2].persona).toBe(nameOf([{ ...chats[2], id: 'c' }], 'c'));
  });

  it('keeps the name and face of a subagent row the computer sent', () => {
    const face = { shape: 'hexagon', color: '#ff5100', face: 'wink' };
    const [one] = peopleIn([{ ...chats[0], parent: 'p', name: 'Beatrice', face }]);

    expect(one.persona).toBe('Beatrice');
    expect(one.face).toEqual(face);
  });

  it('computes only what an older computer does not send', () => {
    const rows = shop.map((row) => ({ ...row, face: lookForChat(row.id) }));
    const two = peopleIn(rows)[1];

    expect(two.persona).toBe(nameOf(shop, 'b'));
    expect(two.face).toEqual(lookForChat('b'));
  });
});
