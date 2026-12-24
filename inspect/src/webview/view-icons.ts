import type { Component } from 'svelte';
import Calculator from '@lucide/svelte/icons/calculator';
import Calendar from '@lucide/svelte/icons/calendar';
import ChartColumn from '@lucide/svelte/icons/chart-column';
import CircleDollarSign from '@lucide/svelte/icons/circle-dollar-sign';
import FileText from '@lucide/svelte/icons/file-text';
import List from '@lucide/svelte/icons/list';
import Table2 from '@lucide/svelte/icons/table-2';
import Users from '@lucide/svelte/icons/users';
import { DEFAULT_TAB_ICON, TabIcon } from '../host/data/view-icon';

export const TAB_ICONS: Record<TabIcon, Component<{ size?: number }>> = {
  [TabIcon.Chart]: ChartColumn,
  [TabIcon.Table]: Table2,
  [TabIcon.Report]: FileText,
  [TabIcon.List]: List,
  [TabIcon.Calculator]: Calculator,
  [TabIcon.People]: Users,
  [TabIcon.Money]: CircleDollarSign,
  [TabIcon.Calendar]: Calendar
};

export const iconOfName = (name: string | undefined): Component<{ size?: number }> => TAB_ICONS[(name as TabIcon) ?? DEFAULT_TAB_ICON] ?? TAB_ICONS[DEFAULT_TAB_ICON];
