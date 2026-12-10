import type { StatsKey } from '$lib/admin/pages';

export type WeeklyRow = { week: string; editor: string; installs: number };
export type RetentionRaw = { cohort: string; installs: number; w1: number; w2: number; w4: number; w8: number };
export type FunnelRow = { step: string; installs: number };
export type SignupRow = { week: string; total: number; confirmed: number; blocked?: number };
export type ActiveRow = { period: string; installs: number; signed_in: number; anonymous: number };
export type Active = { day: ActiveRow[]; week: ActiveRow[] };
export type OnboardingRow = { step: string; viewed: number; completed: number; skipped: number };
export type FeatureRow = { event: string; events: number; installs: number };
export type AgentRow = { agent: string; sessions: number; messages: number; tool_calls: number; allowed: number; rejected: number; cancels: number; errors: number; diffs: number; reverted: number };
export type ErrorRow = { event: string; error_class: string; area: string; events: number; installs: number };
export type FrameworkRow = { framework: string; styling: string; installs: number };
export type SurfaceRow = { editor: string; os: string; ext_version: string; installs: number };
export type EditorUseRow = { editor: string; installs: number; active_7d: number };
export type DiffRaw = { day: string; diffs: number; manual: number; ai: number; reverted: number; lines_added: number; lines_removed: number };
export type EditDimRow = { dim: string; value: string; diffs: number };
export type EngagementRow = { week: string; active: number; returning_installs: number; edits: number; editors: number };

export type StatsSource = {
  weekly: () => Promise<WeeklyRow[]>;
  retention: () => Promise<RetentionRaw[]>;
  signups: () => Promise<SignupRow[]>;
  funnel: () => Promise<FunnelRow[]>;
  active: () => Promise<Active>;
  onboarding: () => Promise<OnboardingRow[]>;
  features: () => Promise<FeatureRow[]>;
  agents: () => Promise<AgentRow[]>;
  errors: () => Promise<ErrorRow[]>;
  frameworks: () => Promise<FrameworkRow[]>;
  surfaces: () => Promise<SurfaceRow[]>;
  bySurface: () => Promise<EditorUseRow[]>;
  diffs: () => Promise<DiffRaw[]>;
  editDims: () => Promise<EditDimRow[]>;
  engagement: () => Promise<EngagementRow[]>;
};

const PERCENT = 100;

const EXTENSION = 'VS Code extension';

const SURFACES: Record<string, string> = {
  desktop: 'Desktop app',
  vscode: EXTENSION,
  cursor: EXTENSION,
  windsurf: EXTENSION,
  vscodium: EXTENSION,
  other: EXTENSION,
  npx: 'npx feega'
};

const SURFACE_ORDER = [...new Set(Object.values(SURFACES))];
const EDIT_DIMS = ['prop_category', 'target', 'file_ext', 'breakpoint', 'state'] as const;

const ONE_DECIMAL = 10;

const ratio = (count: number, total: number) => (total === 0 ? 0 : Math.round((count / total) * ONE_DECIMAL) / ONE_DECIMAL);

const percent = (count: number, total: number) => (total === 0 ? 0 : Math.round((count / total) * PERCENT));

async function block<T>(name: StatsKey, load: () => Promise<T>, only: readonly StatsKey[] | undefined): Promise<T | null> {
  if (only && !only.includes(name)) {
    return null;
  }

  try {
    return await load();
  } catch (error) {
    console.error(`admin stats: ${name} failed`, error);
    return null;
  }
}

function surfaceTotals(rows: EditorUseRow[]) {
  return SURFACE_ORDER.map((surface) => {
    const own = rows.filter((row) => SURFACES[row.editor] === surface);
    return { surface, installs: own.reduce((sum, row) => sum + row.installs, 0), active_7d: own.reduce((sum, row) => sum + row.active_7d, 0) };
  });
}

function rankedDims(rows: EditDimRow[]) {
  return Object.fromEntries(
    EDIT_DIMS.map((dim) => [
      dim,
      rows
        .filter((row) => row.dim === dim)
        .map(({ value, diffs }) => ({ value, diffs }))
        .sort((a, b) => b.diffs - a.diffs)
    ])
  ) as Record<(typeof EDIT_DIMS)[number], { value: string; diffs: number }[]>;
}

export async function loadStats(source: StatsSource, only?: readonly StatsKey[]) {
  const [weekly, retention, signups, funnel, active, onboarding, features, agents, errors, frameworks, surfaces, bySurface, diffs, editDims, engagement] = await Promise.all([
    block('weekly', source.weekly, only),
    block('retention', source.retention, only),
    block('signups', source.signups, only),
    block('funnel', source.funnel, only),
    block('active', source.active, only),
    block('onboarding', source.onboarding, only),
    block('features', source.features, only),
    block('agents', source.agents, only),
    block('errors', source.errors, only),
    block('frameworks', source.frameworks, only),
    block('surfaces', source.surfaces, only),
    block('bySurface', source.bySurface, only),
    block('diffs', source.diffs, only),
    block('editDims', source.editDims, only),
    block('engagement', source.engagement, only)
  ]);

  return {
    weekly,
    retention:
      retention?.map((row) => ({
        cohort: row.cohort,
        installs: row.installs,
        w1: percent(row.w1, row.installs),
        w2: percent(row.w2, row.installs),
        w4: percent(row.w4, row.installs),
        w8: percent(row.w8, row.installs)
      })) ?? null,
    signups,
    funnel: funnel?.map((row) => ({ ...row, percent: percent(row.installs, funnel[0].installs) })) ?? null,
    active,
    onboarding,
    features,
    agents,
    errors,
    frameworks,
    surfaces,
    bySurface: bySurface ? surfaceTotals(bySurface) : null,
    diffs: diffs?.map((row) => ({ ...row, revertRate: percent(row.reverted, row.diffs), aiShare: percent(row.ai, row.diffs) })) ?? null,
    editDims: editDims ? rankedDims(editDims) : null,
    engagement: engagement?.map((row) => ({ ...row, returningShare: percent(row.returning_installs, row.active), editsPerInstall: ratio(row.edits, row.active) })) ?? null
  };
}
