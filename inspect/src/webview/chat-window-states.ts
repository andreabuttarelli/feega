import { Side } from './window-geometry';

export enum WindowState {
  Floating = 'floating',
  DockedLeft = 'docked-left',
  DockedRight = 'docked-right',
  Minimised = 'minimised',
  Expanded = 'expanded'
}

export enum Action {
  Move = 'move',
  Resize = 'resize',
  Dock = 'dock',
  Minimise = 'minimise',
  Restore = 'restore',
  Expand = 'expand',
  Collapse = 'collapse',
  Close = 'close'
}

export enum Frame {
  Free = 'free',
  Dock = 'dock',
  Screen = 'screen',
  Hidden = 'hidden'
}

export enum RailMark {
  Open = 'open',
  Minimised = 'minimised'
}

export type StateRow = { frame: Frame; side: Side; rail: RailMark; allows: Action[] };

const PLACED = [Action.Move, Action.Resize, Action.Dock, Action.Minimise, Action.Expand, Action.Close];

export const WINDOW_STATES: Record<WindowState, StateRow> = {
  [WindowState.Floating]: { frame: Frame.Free, side: Side.None, rail: RailMark.Open, allows: PLACED },
  [WindowState.DockedLeft]: { frame: Frame.Dock, side: Side.Left, rail: RailMark.Open, allows: PLACED },
  [WindowState.DockedRight]: { frame: Frame.Dock, side: Side.Right, rail: RailMark.Open, allows: PLACED },
  [WindowState.Minimised]: { frame: Frame.Hidden, side: Side.None, rail: RailMark.Minimised, allows: [Action.Restore, Action.Close] },
  [WindowState.Expanded]: { frame: Frame.Screen, side: Side.None, rail: RailMark.Open, allows: [Action.Collapse, Action.Close] }
};

export const DOCK_STATE = { [Side.Left]: WindowState.DockedLeft, [Side.Right]: WindowState.DockedRight } as const;
