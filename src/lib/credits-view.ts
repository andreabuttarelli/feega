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

const CREDITS_PER_SQUARE = 100;
const MAX_COLUMNS = 25;

export enum Square {
  Used = 'used',
  UsedAi = 'used_ai',
  UsedMachine = 'used_machine',
  Left = 'left'
}

export type Use = { ai: number; machines: number };

export type SquareState = Square | number;

export function squaresOf(planCredits: number, left: number, use: Use = { ai: 0, machines: 0 }): SquareState[] {
  const total = Math.ceil(planCredits / CREDITS_PER_SQUARE);
  const lit = Math.min(Math.max(left, 0), planCredits) / CREDITS_PER_SQUARE;
  const used = total - lit;
  const whole = Math.floor(used);
  const half = used - whole;

  const aiSquares = use.ai + use.machines > 0 ? Math.round((whole * use.ai) / (use.ai + use.machines)) : 0;
  const usedSquare = (index: number) => {
    if (use.ai + use.machines <= 0) {
      return Square.Used;
    }

    return index < aiSquares ? Square.UsedAi : Square.UsedMachine;
  };

  return Array.from({ length: total }, (_, index): SquareState => {
    if (index < whole) {
      return usedSquare(index);
    }

    return index === whole && half > 0 ? Number(half.toFixed(2)) : Square.Left;
  });
}

export const columnsOf = (count: number): number => Math.min(MAX_COLUMNS, Math.ceil(count / 2));

export enum Access {
  Full = 'full',
  ReadOnly = 'read_only',
  ReadAndExport = 'read_and_export'
}

type Standing = { paymentFailed: boolean; planEnded: boolean; editors: number; seatsPaid: number };

const NO_SEATS = 0;

export function editorAccessOf(standing: Standing, { rank, isOwner }: { rank: number; isOwner: boolean }): Access {
  const team = accessOf(standing);
  if (team !== Access.ReadOnly) {
    return team;
  }

  return isOwner || rank <= standing.seatsPaid ? Access.Full : Access.ReadOnly;
}

export function accessOf({ paymentFailed, planEnded, editors, seatsPaid }: Standing): Access {
  if (paymentFailed || planEnded) {
    return Access.ReadAndExport;
  }

  return seatsPaid > NO_SEATS && editors > seatsPaid ? Access.ReadOnly : Access.Full;
}
