import { describe, expect, it } from 'vitest';
import type { Turning } from './turn-counter';
import { TurnSource, turnSources } from './turn-sources';

const working = (id: string): Turning => ({ id, running: true, waiting: false });

describe('turnSources', () => {
  it('sends every source together and keeps the ids of two sources apart', () => {
    const sent: Turning[][] = [];
    const feed = turnSources({ turns: (turning) => void sent.push(turning) });

    feed(TurnSource.Chats, [working('1')]);
    feed(TurnSource.Runs, [working('1')]);

    expect(sent.at(-1)!.map((turn) => turn.id)).toEqual(['chats:1', 'runs:1']);
  });

  it('a source that ends leaves the others', () => {
    const sent: Turning[][] = [];
    const feed = turnSources({ turns: (turning) => void sent.push(turning) });
    feed(TurnSource.Chats, [working('1')]);
    feed(TurnSource.Routines, [working('r')]);
    feed(TurnSource.Chats, []);

    expect(sent.at(-1)!.map((turn) => turn.id)).toEqual(['routines:r']);
  });
});
