import type { SupabaseClient } from '@supabase/supabase-js';

export enum UseGroup {
  Day = 'day',
  Week = 'week',
  Month = 'month'
}

export type UsePeriod = { start: string; credits: number };

type Debit = { amount: number; created_at: string };

type Grouping = { periods: number; startOf: (at: Date) => Date; back: (start: Date, periods: number) => Date };

const PAGE = 1000;
const MAX_PAGES = 20;
const WEEK_DAYS = 7;

const utc = (year: number, month: number, day: number) => new Date(Date.UTC(year, month, day));

const dayOf = (at: Date) => utc(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate());
const daysBack = (start: Date, days: number) => utc(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() - days);

const GROUPINGS: Record<UseGroup, Grouping> = {
  [UseGroup.Day]: { periods: 30, startOf: dayOf, back: daysBack },
  [UseGroup.Week]: { periods: 12, startOf: (at) => daysBack(dayOf(at), (at.getUTCDay() + WEEK_DAYS - 1) % WEEK_DAYS), back: (start, weeks) => daysBack(start, weeks * WEEK_DAYS) },
  [UseGroup.Month]: { periods: 12, startOf: (at) => utc(at.getUTCFullYear(), at.getUTCMonth(), 1), back: (start, months) => utc(start.getUTCFullYear(), start.getUTCMonth() - months, 1) }
};

export const useGroupOf = (value: string | null): UseGroup | null => Object.values(UseGroup).find((group) => group === value) ?? null;

const keyOf = (start: Date) => start.toISOString().slice(0, 10);

const startsOf = ({ periods, startOf, back }: Grouping, now: Date): Date[] => Array.from({ length: periods }, (_, index) => back(startOf(now), periods - 1 - index));

async function debitsSince(db: SupabaseClient, orgId: string, since: Date): Promise<{ debits: Debit[]; complete: boolean }> {
  const debits: Debit[] = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { data, error } = await db
      .from('credit_ledger')
      .select('amount, created_at')
      .eq('org_id', orgId)
      .eq('kind', 'debit')
      .eq('source', 'ai_usage')
      .gte('created_at', since.toISOString())
      .order('created_at', { ascending: false })
      .range(page * PAGE, (page + 1) * PAGE - 1);
    if (error) {
      throw new Error(`credit_ledger read failed: ${error.message}`);
    }
    debits.push(...((data ?? []) as Debit[]));
    if ((data ?? []).length < PAGE) {
      return { debits, complete: true };
    }
  }

  return { debits, complete: false };
}

export async function creditUse(db: SupabaseClient, orgId: string, group: UseGroup, now: Date = new Date()): Promise<UsePeriod[]> {
  const grouping = GROUPINGS[group];
  const starts = startsOf(grouping, now);
  const { debits, complete } = await debitsSince(db, orgId, starts[0]!);
  const spent = new Map<string, number>();
  for (const { amount, created_at } of debits) {
    const key = keyOf(grouping.startOf(new Date(created_at)));
    spent.set(key, (spent.get(key) ?? 0) + Number(amount));
  }
  const oldest = debits.at(-1)?.created_at;
  const read = complete || !oldest ? starts : starts.filter((start) => start.getTime() > Date.parse(oldest));

  return read.map((start) => ({ start: keyOf(start), credits: spent.get(keyOf(start)) ?? 0 }));
}
