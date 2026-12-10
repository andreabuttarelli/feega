import { describe, expect, it } from 'vitest';
import { RoomRole, peersOf, roomMessageOf } from './room';

describe('peersOf', () => {
  it('lists every member once, in the order they joined, as the prototype room did', () => {
    const state = {
      b: [{ name: 'bo', role: RoomRole.Computer, joinedAt: 2 }],
      a: [{ name: 'ada', role: RoomRole.Editor, joinedAt: 1, selection: 'src/App.svelte:3:1' }]
    };

    expect(peersOf(state, 'a')).toEqual({
      kind: 'peers',
      self: 'a',
      peers: [
        { userId: 'a', name: 'ada', role: RoomRole.Editor, selection: 'src/App.svelte:3:1' },
        { userId: 'b', name: 'bo', role: RoomRole.Computer, selection: undefined }
      ]
    });
  });

  it('carries a member https avatar and drops an unsafe one', () => {
    const state = { a: [{ name: 'ada', avatar: 'https://s.co/a.webp', joinedAt: 1 }], b: [{ name: 'bo', avatar: 'javascript:alert(1)', joinedAt: 2 }] };

    expect(peersOf(state, 'a').peers.map((p) => p.avatar)).toEqual(['https://s.co/a.webp', undefined]);
  });

  it('carries the view a member is in and drops a local path in it', () => {
    const view = { route: '/pricing', kind: 'page', size: 'phone' };
    const state = { a: [{ name: 'ada', joinedAt: 1, view }], b: [{ name: 'bo', joinedAt: 2, view: { route: '/', kind: 'component', component: { name: 'Card', file: '/Users/bo/Card.svelte' } } }] };

    const peers = peersOf(state, 'a').peers;

    expect(peers[0].view).toEqual(view);
    expect(peers[1].view?.component).toBeUndefined();
  });

  it('skips a member whose presence carries no name', () => {
    expect(peersOf({ x: [{}], a: [{ name: 'ada', role: RoomRole.Editor, joinedAt: 1 }] }, 'a').peers.map((p) => p.userId)).toEqual(['a']);
  });
});

describe('roomMessageOf', () => {
  it('turns a broadcast ask into the question the page hands to the editor', () => {
    expect(roomMessageOf('ask', { from: 'feega', id: 'q1', ask: 'selection' })).toEqual({ kind: 'ask', from: 'feega', id: 'q1', ask: 'selection' });
  });

  it('turns a broadcast write into the write message the page already handles', () => {
    expect(roomMessageOf('write', { from: 'ada', path: 'a.ts', content: 'x' })).toEqual({ kind: 'write', from: 'ada', path: 'a.ts', content: 'x' });
  });
});
