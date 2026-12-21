import { describe, expect, it } from 'vitest';
import { readReceipts, RECEIPT_DELAY_MS, RECEIPT_KEEP_MS, type PendingSend, type ReceiptStore } from './receipts';

const NOW = 1_800_000_000_000;

const pending = (ticketId: string, deviceId: string, ageMs = RECEIPT_DELAY_MS + 1): PendingSend => ({ id: `row-${ticketId}`, deviceId, ticketId, sentAt: NOW - ageMs });

const run = async (sends: PendingSend[], receipts: Record<string, { gone: boolean }>) => {
  const checked: string[] = [];
  const removed: string[] = [];
  const asked: number[] = [];
  const store: ReceiptStore = {
    pending: async (beforeMs) => (asked.push(beforeMs), sends),
    markChecked: async (ids) => void checked.push(...ids),
    remove: async (ids) => void removed.push(...ids)
  };

  const outcome = await readReceipts({ store, expo: { receipts: async () => receipts }, now: () => NOW });

  return { checked, removed, asked, outcome };
};

describe('readReceipts', () => {
  it('asks only for sends old enough to have a receipt', async () => {
    const { asked } = await run([], {});

    expect(asked).toEqual([NOW - RECEIPT_DELAY_MS]);
  });

  it('drops the token of a device Expo reports as gone, once', async () => {
    const { removed, checked } = await run([pending('a', 'd1'), pending('b', 'd1'), pending('c', 'd2')], { a: { gone: true }, b: { gone: true }, c: { gone: false } });

    expect(removed).toEqual(['d1']);
    expect(checked).toEqual(['row-a', 'row-b', 'row-c']);
  });

  it('keeps a send without receipt for a later run, until Expo forgets it', async () => {
    const { checked } = await run([pending('a', 'd1'), pending('old', 'd1', RECEIPT_KEEP_MS + 1)], {});

    expect(checked).toEqual(['row-old']);
  });
});
