import type { Item } from '@feega/live-edit/design-system';
import { diffTokens } from '@feega/live-edit/token-import';
import { DiffAction, type DiffRow, type ImportRow, type ImportToken, type Skipped } from '@feega/live-edit/import-kinds';
import { keyOf } from './figma-view';

export type WriteResult = { ok: true; count: number; skipped: Skipped[] } | { ok: false; reason: string };

export type ReviewDeps = { scan: () => Promise<Item[]>; write: (rows: ImportRow[]) => Promise<WriteResult> };

export type Applied = { count: number; kinds: DiffRow['kind'][]; skipped: Skipped[] };

export type ReviewOutcome = { applied: Applied } | { rows: DiffRow[]; error: string };

export function tokenReview({ scan, write }: ReviewDeps) {
  let offered: DiffRow[] = [];

  async function offer(tokens: ImportToken[]): Promise<DiffRow[]> {
    offered = diffTokens(tokens, await scan());

    return offered;
  }

  async function apply(keys: string[]): Promise<ReviewOutcome | null> {
    const chosen = new Set(keys);
    const rows = offered.filter((row) => row.action !== DiffAction.Skip && chosen.has(keyOf(row)));
    if (!rows.length) {
      return null;
    }
    const out = await write(rows.map(({ name, figma, mode }) => ({ name, value: figma, mode })));

    return out.ok ? { applied: { count: out.count, kinds: rows.map(({ kind }) => kind), skipped: out.skipped } } : { rows: offered, error: out.reason };
  }

  return { offer, apply };
}
