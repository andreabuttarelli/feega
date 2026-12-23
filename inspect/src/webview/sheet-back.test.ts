import { describe, expect, it } from 'vitest';
import { sheetBack, type HistoryPort } from './sheet-back';

const portOf = () => {
  const calls: string[] = [];
  const port: HistoryPort = { push: () => void calls.push('push'), go: (steps) => void calls.push(`go ${steps}`) };

  return { port, calls };
};

describe('sheetBack', () => {
  it('adds one history entry for each sheet that opens', () => {
    const { port, calls } = portOf();
    const back = sheetBack(port);
    back.sync(1);
    back.sync(2);

    expect(calls).toEqual(['push', 'push']);
  });

  it('the back gesture asks to close one sheet', () => {
    const { port } = portOf();
    const back = sheetBack(port);
    back.sync(2);

    expect(back.popped()).toBe(true);
    expect(back.popped()).toBe(true);
    expect(back.popped()).toBe(false);
  });

  it('closing sheets from the screen removes their entries in one step', () => {
    const { port, calls } = portOf();
    const back = sheetBack(port);
    back.sync(2);
    calls.length = 0;
    back.sync(0);

    expect(calls).toEqual(['go -2']);
  });

  it('the pop that closing from the screen causes is not a back gesture', () => {
    const { port } = portOf();
    const back = sheetBack(port);
    back.sync(1);
    back.sync(0);

    expect(back.popped()).toBe(false);
  });

  it('a back gesture with no sheet open is left to the page', () => {
    const { port } = portOf();

    expect(sheetBack(port).popped()).toBe(false);
  });
});
