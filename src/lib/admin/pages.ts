import { INTERNAL_PARAM } from './internal-scope';

export enum AdminPage {
  Overview = 'overview',
  Growth = 'growth',
  Adoption = 'adoption',
  Collaboration = 'collaboration',
  Geography = 'geography',
  Realtime = 'realtime',
  Retention = 'retention',
  Usage = 'usage',
  Projects = 'projects',
  Billing = 'billing',
  Sandboxes = 'sandboxes',
  Traffic = 'traffic',
  Funnel = 'funnel',
  Errors = 'errors',
  Devices = 'devices',
  Sources = 'sources'
}

export enum AdminSection {
  Stats = 'stats',
  Crm = 'crm'
}

export enum AdminExtra {
  InsightsActive = 'insightsActive',
  InsightsCountries = 'insightsCountries',
  InsightsRetention = 'insightsRetention',
  Growth = 'growth',
  Adoption = 'adoption',
  Collaboration = 'collaboration',
  Billing = 'billing',
  Projects = 'projects',
  Reach = 'reach',
  Traffic = 'traffic'
}

export type StatsKey =
  | 'weekly'
  | 'retention'
  | 'signups'
  | 'funnel'
  | 'active'
  | 'onboarding'
  | 'features'
  | 'agents'
  | 'errors'
  | 'frameworks'
  | 'surfaces'
  | 'bySurface'
  | 'diffs'
  | 'editDims'
  | 'engagement';

type AdminPageEntry = { id: AdminPage; href: string; label: string; stats: readonly StatsKey[]; extras: readonly AdminExtra[]; ranged: boolean; internal: boolean };

export const ADMIN_ROOT = '/app/admin';
export const ADMIN_HOME = `${ADMIN_ROOT}/stats`;
export const CRM_HOME = `${ADMIN_ROOT}/crm`;

const RANGE_PARAMS = ['range', 'from', 'to'];
const KEPT_PARAMS = [...RANGE_PARAMS, INTERNAL_PARAM];
const TRAILING_SLASHES = /\/+$/;

export const ADMIN_PAGES: readonly AdminPageEntry[] = [
  { id: AdminPage.Overview, href: ADMIN_HOME, label: 'Overview', stats: ['active', 'signups', 'engagement'], extras: [AdminExtra.InsightsActive, AdminExtra.Reach], ranged: true, internal: true },
  { id: AdminPage.Growth, href: `${ADMIN_HOME}/growth`, label: 'Growth', stats: ['signups'], extras: [AdminExtra.Growth], ranged: true, internal: true },
  { id: AdminPage.Adoption, href: `${ADMIN_HOME}/adoption`, label: 'Adoption', stats: [], extras: [AdminExtra.Adoption], ranged: true, internal: true },
  { id: AdminPage.Collaboration, href: `${ADMIN_HOME}/collaboration`, label: 'Collaboration', stats: [], extras: [AdminExtra.Collaboration], ranged: true, internal: false },
  { id: AdminPage.Geography, href: `${ADMIN_HOME}/geography`, label: 'Geography', stats: [], extras: [AdminExtra.InsightsCountries], ranged: true, internal: true },
  { id: AdminPage.Realtime, href: `${ADMIN_HOME}/realtime`, label: 'Realtime', stats: [], extras: [AdminExtra.InsightsActive], ranged: false, internal: false },
  { id: AdminPage.Retention, href: `${ADMIN_HOME}/retention`, label: 'Retention', stats: ['retention', 'funnel'], extras: [AdminExtra.InsightsRetention], ranged: true, internal: true },
  {
    id: AdminPage.Usage,
    href: `${ADMIN_HOME}/usage`,
    label: 'Usage',
    stats: ['bySurface', 'weekly', 'surfaces', 'onboarding', 'diffs', 'editDims', 'features', 'agents', 'errors', 'frameworks'],
    extras: [],
    ranged: false,
    internal: true
  },
  { id: AdminPage.Projects, href: `${ADMIN_HOME}/projects`, label: 'Projects', stats: [], extras: [AdminExtra.Projects], ranged: false, internal: false },
  { id: AdminPage.Billing, href: `${ADMIN_HOME}/billing`, label: 'Billing', stats: [], extras: [AdminExtra.Billing], ranged: true, internal: false },
  { id: AdminPage.Sandboxes, href: `${ADMIN_HOME}/sandboxes`, label: 'Sandboxes', stats: [], extras: [], ranged: false, internal: false },
  { id: AdminPage.Traffic, href: `${ADMIN_HOME}/traffic`, label: 'Traffic', stats: [], extras: [AdminExtra.Traffic], ranged: true, internal: false },
  { id: AdminPage.Funnel, href: `${ADMIN_HOME}/funnel`, label: 'Funnel', stats: [], extras: [], ranged: true, internal: true },
  { id: AdminPage.Errors, href: `${ADMIN_HOME}/errors`, label: 'Errors', stats: [], extras: [], ranged: true, internal: true },
  { id: AdminPage.Sources, href: `${ADMIN_HOME}/sources`, label: 'Sources', stats: [], extras: [], ranged: true, internal: true },
  { id: AdminPage.Devices, href: `${ADMIN_HOME}/devices`, label: 'Internal devices', stats: [], extras: [], ranged: false, internal: false }
];

const trimmed = (pathname: string) => (pathname.length > 1 ? pathname.replace(TRAILING_SLASHES, '') : pathname);

export const isAdminPath = (pathname: string) => trimmed(pathname).startsWith(ADMIN_ROOT);

export const activeAdminPage = (pathname: string): AdminPage | null => ADMIN_PAGES.find((page) => page.href === trimmed(pathname))?.id ?? null;

export const pageEntry = (id: AdminPage) => ADMIN_PAGES.find((page) => page.id === id) as AdminPageEntry;

export function adminHref(href: string, search: string) {
  const params = new URLSearchParams(search);
  const kept = new URLSearchParams(KEPT_PARAMS.filter((name) => params.has(name)).map((name) => [name, params.get(name) as string]));
  const query = kept.toString();

  return query ? `${href}?${query}` : href;
}

export enum CrmPage {
  Today = 'today',
  Contacts = 'contacts',
  Pipeline = 'pipeline',
  Influencers = 'influencers',
  Templates = 'templates',
  Import = 'import'
}

type CrmPageEntry = { id: CrmPage; href: string; label: string };

export const CRM_PAGES: readonly CrmPageEntry[] = [
  { id: CrmPage.Today, href: CRM_HOME, label: 'Today' },
  { id: CrmPage.Contacts, href: `${CRM_HOME}/contacts`, label: 'Contacts' },
  { id: CrmPage.Pipeline, href: `${CRM_HOME}/pipeline`, label: 'Pipeline' },
  { id: CrmPage.Influencers, href: `${CRM_HOME}/influencers`, label: 'Influencers' },
  { id: CrmPage.Templates, href: `${CRM_HOME}/templates`, label: 'Email templates' },
  { id: CrmPage.Import, href: `${CRM_HOME}/import`, label: 'Import' }
];

export const CONTACT_PATH = /^\/app\/admin\/crm\/contacts\/[^/]+$/;

export const INFLUENCER_PATH = /^\/app\/admin\/crm\/influencers\/[^/]+$/;

export function activeCrmPage(pathname: string): CrmPage | null {
  const path = trimmed(pathname);
  const nested = [...CRM_PAGES].reverse().find((page) => page.id !== CrmPage.Today && path.startsWith(page.href));

  return nested?.id ?? (path === CRM_HOME ? CrmPage.Today : null);
}
