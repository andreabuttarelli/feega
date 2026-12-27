import type { Component } from 'svelte';
import BarChart3 from '@lucide/svelte/icons/chart-column';
import Table2 from '@lucide/svelte/icons/table-2';
import LayoutDashboard from '@lucide/svelte/icons/layout-dashboard';
import FileText from '@lucide/svelte/icons/file-text';
import Users from '@lucide/svelte/icons/users';
import CircleDollarSign from '@lucide/svelte/icons/circle-dollar-sign';
import Mail from '@lucide/svelte/icons/mail';
import Star from '@lucide/svelte/icons/star';
import Bug from '@lucide/svelte/icons/bug';
import Globe from '@lucide/svelte/icons/globe';
import { NavIcon } from '../host/nav/nav-spec';

export const PIN_ICONS: Record<NavIcon, Component<{ size?: number }>> = {
  [NavIcon.Chart]: BarChart3,
  [NavIcon.Table]: Table2,
  [NavIcon.Dashboard]: LayoutDashboard,
  [NavIcon.Page]: FileText,
  [NavIcon.Users]: Users,
  [NavIcon.Money]: CircleDollarSign,
  [NavIcon.Mail]: Mail,
  [NavIcon.Star]: Star,
  [NavIcon.Bug]: Bug,
  [NavIcon.Globe]: Globe
};
