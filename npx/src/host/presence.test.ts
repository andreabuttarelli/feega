import { describe, expect, it } from 'vitest';
import type { Present } from '../../../packages/share-protocol/src/frame';
import { ToView } from '../../../inspect/src/messages';
import { presenceTo } from './presence';

const ada: Present = { userId: 'ada', name: 'Ada', role: 'editor', selection: 'a.tsx:1:1' };

describe('presence on a host', () => {
  it('says nothing to the local editor while nobody has ever attached', () => {
    const said: object[] = [];
    const tell = presenceTo((message) => void said.push(message));

    tell([]);

    expect(said).toEqual([]);
  });

  it('shows the editor who is attached, with what each one selected', () => {
    const said: object[] = [];
    const tell = presenceTo((message) => void said.push(message));

    tell([ada]);

    expect(said).toEqual([{ kind: ToView.Peers, peers: [ada] }]);
  });

  it('says once that everyone left, and then stays quiet again', () => {
    const said: object[] = [];
    const tell = presenceTo((message) => void said.push(message));

    tell([ada]);
    tell([]);
    tell([]);

    expect(said).toEqual([{ kind: ToView.Peers, peers: [ada] }, { kind: ToView.Peers, peers: [] }]);
  });
});
