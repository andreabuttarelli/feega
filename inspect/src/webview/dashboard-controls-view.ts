import { Range, type ControlState } from '../host/data/dashboard-controls';

export const RANGE_LABEL: Record<Range, string> = {
  [Range.Week]: '7 days',
  [Range.Month]: '30 days',
  [Range.Quarter]: '90 days',
  [Range.Custom]: 'Custom'
};

export const withRange = (state: ControlState, range: Range): ControlState => ({ ...state, range });

export const withDates = (state: ControlState, from: string, to: string): ControlState => ({ ...state, range: Range.Custom, from, to });

export const withCompare = (state: ControlState, compare: boolean): ControlState => ({ ...state, compare });

export function withFilter(state: ControlState, field: string, value: string): ControlState {
  const { [field]: _removed, ...rest } = state.filters;

  return { ...state, filters: value ? { ...rest, [field]: value } : rest };
}

export const customReady = (state: ControlState) => state.range !== Range.Custom || Boolean(state.from && state.to);
