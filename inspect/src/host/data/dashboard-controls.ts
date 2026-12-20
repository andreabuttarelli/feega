export enum Range {
  Week = '7d',
  Month = '30d',
  Quarter = '90d',
  Custom = 'custom'
}

export enum Interval {
  Day = 'day',
  Week = 'week',
  Month = 'month'
}

export const RANGE_DAYS: Record<Exclude<Range, Range.Custom>, number> = {
  [Range.Week]: 7,
  [Range.Month]: 30,
  [Range.Quarter]: 90
};

export type ControlState = { range: Range; from?: string; to?: string; compare: boolean; filters: Record<string, string> };

export type ControlsSpec = { ranges: Range[]; range: Range; compare: boolean; filters: string[] };

export const DEFAULT_CONTROLS: ControlState = { range: Range.Month, compare: false, filters: {} };

export const DEFAULT_RANGES = [Range.Week, Range.Month, Range.Quarter];

export const initialControls = (spec: ControlsSpec | null): ControlState => ({ ...DEFAULT_CONTROLS, range: spec?.range ?? DEFAULT_CONTROLS.range });
