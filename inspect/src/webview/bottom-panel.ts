import type { Component } from 'svelte';
import { BottomItem } from './bottom-bar';
import LogsPanel from './LogsPanel.svelte';
import MotionPanel from './MotionPanel.svelte';

export enum BottomPanel {
  None = 'none',
  Motion = 'motion',
  Logs = 'logs'
}

export const BOTTOM_PANELS: Record<Exclude<BottomPanel, BottomPanel.None>, Component> = {
  [BottomPanel.Motion]: MotionPanel,
  [BottomPanel.Logs]: LogsPanel
};

export const ITEM_OF_PANEL: Record<Exclude<BottomPanel, BottomPanel.None>, BottomItem> = {
  [BottomPanel.Motion]: BottomItem.Motion,
  [BottomPanel.Logs]: BottomItem.Logs
};

export function shownPanel(open: { motion: boolean; logs: boolean }): BottomPanel {
  if (open.motion) {
    return BottomPanel.Motion;
  }

  return open.logs ? BottomPanel.Logs : BottomPanel.None;
}
