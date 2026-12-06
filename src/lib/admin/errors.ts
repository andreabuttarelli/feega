import type { UsageRow } from './usage-row';

export const ERROR_EVENTS: readonly string[] = ['dev_server_failed', 'framework_unsupported', 'no_project', 'error_webview', 'ai_session_error'];

export const NO_HINT = 'no description (sent by an older version)';
export const UNKNOWN_CLASS = 'unknown';
export const OTHER_CLASS = 'other';
export const SHORT_ID_LENGTH = 8;
export const LOG_PAGE_SIZE = 25;

export type Incident = {
  id: string;
  installId: string;
  sessionId: string | null;
  event: string;
  errorClass: string;
  hint: string | null;
  area: string | null;
  surface: string;
  os: string;
  framework: string;
  extVersion: string;
  country: string;
  count: number;
  firstAt: string;
  lastAt: string;
};

export type LogRow = Omit<Incident, 'installId'> & { install: string };

export type ClassRow = {
  errorClass: string;
  incidents: number;
  events: number;
  installs: number;
  firstAt: string;
  lastAt: string;
  previous: number;
  trend: number | null;
  surface: string;
  os: string;
  framework: string;
};

export type LogFilters = { event: string; errorClass: string; surface: string; os: string; framework: string };

const PERCENT = 100;
const MS_PER_DAY = 86_400_000;
const NONE = '-';
const SEPARATOR = '|';

export const isErrorRow = (row: UsageRow) => ERROR_EVENTS.includes(row.event) || row.error_class !== null;

const floodKey = (row: UsageRow) => [row.install_id, row.session_id, row.event, row.error_class ?? UNKNOWN_CLASS].join(SEPARATOR);

export function collapseFloods(rows: UsageRow[]): Incident[] {
  const sorted = [...rows].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const incidents = new Map<string, Incident>();

  for (const row of sorted) {
    const key = floodKey(row);
    const known = incidents.get(key);

    if (known) {
      known.count += 1;
      known.lastAt = row.created_at;
      known.id = row.id;
      known.hint ??= row.error_hint;
      continue;
    }

    incidents.set(key, {
      id: row.id,
      installId: row.install_id,
      sessionId: row.session_id,
      event: row.event,
      errorClass: row.error_class ?? UNKNOWN_CLASS,
      hint: row.error_hint,
      area: row.area,
      surface: row.editor ?? NONE,
      os: row.os ?? NONE,
      framework: row.framework ?? NONE,
      extVersion: row.ext_version,
      country: row.country ?? NONE,
      count: 1,
      firstAt: row.created_at,
      lastAt: row.created_at
    });
  }

  return [...incidents.values()].sort((a, b) => b.lastAt.localeCompare(a.lastAt));
}

export const publicRow = ({ installId, ...rest }: Incident): LogRow => ({ ...rest, install: installId.slice(0, SHORT_ID_LENGTH) });

export const trendOf = (current: number, previous: number) => (previous === 0 ? null : Math.round(((current - previous) / previous) * PERCENT));

function mostCommon(values: string[]) {
  const counts = new Map<string, number>();

  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }

  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? NONE;
}

export function topClasses(current: Incident[], previous: Incident[]): ClassRow[] {
  const classes = Map.groupBy(current, (incident) => incident.errorClass);
  const before = Map.groupBy(previous, (incident) => incident.errorClass);

  return [...classes]
    .map(([errorClass, incidents]): ClassRow => {
      const times = incidents.flatMap((incident) => [incident.firstAt, incident.lastAt]).sort();
      const earlier = before.get(errorClass)?.length ?? 0;

      return {
        errorClass,
        incidents: incidents.length,
        events: incidents.reduce((sum, incident) => sum + incident.count, 0),
        installs: new Set(incidents.map((incident) => incident.installId)).size,
        firstAt: times[0],
        lastAt: times.at(-1) as string,
        previous: earlier,
        trend: trendOf(incidents.length, earlier),
        surface: mostCommon(incidents.map((incident) => incident.surface)),
        os: mostCommon(incidents.map((incident) => incident.os)),
        framework: mostCommon(incidents.map((incident) => incident.framework))
      };
    })
    .sort((a, b) => b.incidents - a.incidents || a.errorClass.localeCompare(b.errorClass));
}

const dayOf = (iso: string) => iso.slice(0, 10);

export function dailyByClass(incidents: Incident[], range: { from: string; to: string }, limit: number) {
  const ranked = topClasses(incidents, []).map((entry) => entry.errorClass);
  const shown = ranked.slice(0, limit);
  const classes = ranked.length > limit ? [...shown, OTHER_CLASS] : shown;
  const days: { day: string; total: number; byClass: Record<string, number>; inOther: Record<string, number> }[] = [];

  for (let day = range.from; day <= range.to; day = new Date(Date.parse(day) + MS_PER_DAY).toISOString().slice(0, 10)) {
    const own = incidents.filter((incident) => dayOf(incident.lastAt) === day);
    const byClass: Record<string, number> = {};
    const inOther: Record<string, number> = {};

    for (const incident of own) {
      const key = shown.includes(incident.errorClass) ? incident.errorClass : OTHER_CLASS;

      byClass[key] = (byClass[key] ?? 0) + 1;

      if (key === OTHER_CLASS) {
        inOther[incident.errorClass] = (inOther[incident.errorClass] ?? 0) + 1;
      }
    }

    days.push({ day, total: own.length, byClass, inOther: Object.fromEntries(Object.entries(inOther).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) });
  }

  return { days, classes };
}

export function pageLog(incidents: Incident[], filters: LogFilters, page: number, size: number) {
  const matching = incidents.filter(
    (incident) =>
      (!filters.event || incident.event === filters.event) &&
      (!filters.errorClass || incident.errorClass === filters.errorClass) &&
      (!filters.surface || incident.surface === filters.surface) &&
      (!filters.os || incident.os === filters.os) &&
      (!filters.framework || incident.framework === filters.framework)
  );
  const pages = Math.max(1, Math.ceil(matching.length / size));
  const current = Math.min(Math.max(1, page), pages);

  return { rows: matching.slice((current - 1) * size, current * size), total: matching.length, page: current, pages };
}
