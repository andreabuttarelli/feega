const SMALL_EDIT_CREDITS = 2.53;
const ROUND_TO = 10;
const PERCENT = 100;
const THOUSAND = 1000;
const MS_PER_DAY = 86_400_000;

export const RECOMMENDED_PLAN_PRICE = 50;

export const smallEdits = (credits: number): number => Math.round(credits / SMALL_EDIT_CREDITS / ROUND_TO) * ROUND_TO;

export const perThousand = (price: number, credits: number): number => (price / credits) * THOUSAND;

export type Usage = { used: number; left: number; usedPercent: number };

export function usageOf(planCredits: number, left: number): Usage {
  const kept = Math.min(Math.max(left, 0), planCredits);
  const used = planCredits - kept;

  return { used, left: kept, usedPercent: planCredits === 0 ? 0 : Math.round((used / planCredits) * PERCENT) };
}

export function daysUntil(iso: string | null, now: Date): number | null {
  if (!iso) {
    return null;
  }

  return Math.max(0, Math.floor((new Date(iso).getTime() - now.getTime()) / MS_PER_DAY));
}
