import { redirect } from '@sveltejs/kit';
import type { LayoutLoad } from './$types';
import { OrgRoleName } from '$lib/org-roles';
import { browser } from '$app/environment';
import { loadBootstrap, warmBootstrap } from '$lib/dashboard/api';
import { warmDashboardSettings } from '$lib/settings/api';
import { DASHBOARD_PATH } from '$lib/app-routes';

export const ssr = false;

const SEE_OTHER = 303;
const STUDIO_PATH = '/studio';

const openedInsideDashboard = browser && location.pathname.startsWith(DASHBOARD_PATH);

if (openedInsideDashboard) {
  warmBootstrap();
  warmDashboardSettings(new URL(location.href));
}

export const load: LayoutLoad = async ({ depends, data }) => {
  const { shell } = await loadBootstrap(depends);
  if (shell.org.role === OrgRoleName.ContentEditor) {
    throw redirect(SEE_OTHER, STUDIO_PATH);
  }

  return { ...shell, emailUnproven: data.emailUnproven };
};
