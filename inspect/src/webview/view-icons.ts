import type { Component } from 'svelte';
import Calculator from '@lucide/svelte/icons/calculator';
import Calendar from '@lucide/svelte/icons/calendar';
import ChartColumn from '@lucide/svelte/icons/chart-column';
import CircleDollarSign from '@lucide/svelte/icons/circle-dollar-sign';
import FileText from '@lucide/svelte/icons/file-text';
import List from '@lucide/svelte/icons/list';
import Table2 from '@lucide/svelte/icons/table-2';
import Users from '@lucide/svelte/icons/users';
import AppWindow from '@lucide/svelte/icons/app-window';
import LayoutDashboard from '@lucide/svelte/icons/layout-dashboard';
import Workflow from '@lucide/svelte/icons/workflow';
import Globe from '@lucide/svelte/icons/globe';
import Smartphone from '@lucide/svelte/icons/smartphone';
import Palette from '@lucide/svelte/icons/palette';
import MessageCircle from '@lucide/svelte/icons/message-circle';
import Sparkles from '@lucide/svelte/icons/sparkles';
import Rocket from '@lucide/svelte/icons/rocket';
import Star from '@lucide/svelte/icons/star';
import PanelsTopLeft from '@lucide/svelte/icons/panels-top-left';
import Ellipsis from '@lucide/svelte/icons/ellipsis';
import { DEFAULT_TAB_ICON, TabIcon } from '../host/data/view-icon';

export const TAB_ICONS: Record<TabIcon, Component<{ size?: number }>> = {
  [TabIcon.Chart]: ChartColumn,
  [TabIcon.Table]: Table2,
  [TabIcon.Report]: FileText,
  [TabIcon.List]: List,
  [TabIcon.Calculator]: Calculator,
  [TabIcon.People]: Users,
  [TabIcon.Money]: CircleDollarSign,
  [TabIcon.Calendar]: Calendar,
  [TabIcon.Page]: AppWindow,
  [TabIcon.Board]: LayoutDashboard,
  [TabIcon.Flow]: Workflow,
  [TabIcon.Globe]: Globe,
  [TabIcon.Phone]: Smartphone,
  [TabIcon.Palette]: Palette,
  [TabIcon.Chat]: MessageCircle,
  [TabIcon.Sparkles]: Sparkles,
  [TabIcon.Rocket]: Rocket,
  [TabIcon.Star]: Star,
  [TabIcon.Layout]: PanelsTopLeft,
  [TabIcon.More]: Ellipsis
};

export const iconOfName = (name: string | undefined): Component<{ size?: number }> => TAB_ICONS[(name as TabIcon) ?? DEFAULT_TAB_ICON] ?? TAB_ICONS[DEFAULT_TAB_ICON];
