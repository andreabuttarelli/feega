import { describe, expect, it } from 'vitest';
import { leaseKeeper } from '../lease/keeper';
import { bindLeaseSignals } from './lease-signals';

describe('use that a board swallows', () => {
  it('still counts when an inner element stops the event from bubbling', () => {
    const reports: number[] = [];
    const keeper = leaseKeeper({ now: () => 1_000_000, report: () => void reports.push(1) });
    const stop = bindLeaseSignals(document, keeper);
    const board = document.createElement('div');
    board.addEventListener('pointerdown', (event) => event.stopPropagation());
    document.body.append(board);

    board.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    keeper.tick();

    expect(reports).toEqual([1]);
    stop();
  });
});
