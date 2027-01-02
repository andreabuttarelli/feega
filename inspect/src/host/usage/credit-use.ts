export enum UseGroup {
  Day = 'day',
  Week = 'week',
  Month = 'month'
}

export type UsePeriod = { start: string; credits: number };

export type CreditUse = { by: UseGroup; periods: UsePeriod[] };
