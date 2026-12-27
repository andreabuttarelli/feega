import type { Component } from 'svelte';
import Monitor from '@lucide/svelte/icons/monitor';
import RectangleHorizontal from '@lucide/svelte/icons/rectangle-horizontal';
import StretchVertical from '@lucide/svelte/icons/stretch-vertical';
import { PageHeight } from './page-height';

export const PAGE_HEIGHT_ICONS: Record<PageHeight, Component> = {
  [PageHeight.Full]: StretchVertical,
  [PageHeight.Classic]: RectangleHorizontal,
  [PageHeight.Device]: Monitor
};
