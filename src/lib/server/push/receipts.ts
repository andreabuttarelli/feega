import type { ReceiptPort } from './expo-api';

export const RECEIPT_DELAY_MS = 15 * 60 * 1000;
export const RECEIPT_KEEP_MS = 24 * 60 * 60 * 1000;

export type PendingSend = { id: string; deviceId: string | null; ticketId: string; sentAt: number };

export interface ReceiptStore {
  pending(sentBeforeMs: number): Promise<PendingSend[]>;
  markChecked(ids: string[]): Promise<void>;
  remove(deviceIds: string[]): Promise<void>;
}

export type ReceiptDeps = { store: ReceiptStore; expo: ReceiptPort; now: () => number };

export type ReceiptOutcome = { checked: number; removed: number };

export async function readReceipts({ store, expo, now }: ReceiptDeps): Promise<ReceiptOutcome> {
  const at = now();
  const sends = await store.pending(at - RECEIPT_DELAY_MS);
  if (sends.length === 0) {
    return { checked: 0, removed: 0 };
  }

  const receipts = await expo.receipts(sends.map((send) => send.ticketId));
  const settled = sends.filter((send) => receipts[send.ticketId] || at - send.sentAt > RECEIPT_KEEP_MS);
  const gone = [...new Set(sends.filter((send) => receipts[send.ticketId]?.gone && send.deviceId).map((send) => send.deviceId!))];

  if (gone.length > 0) {
    await store.remove(gone);
  }
  await store.markChecked(settled.map((send) => send.id));

  return { checked: settled.length, removed: gone.length };
}
