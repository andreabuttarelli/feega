import { LOG_PAGE_SIZE, collapseFloods, dailyByClass, isErrorRow, pageLog, publicRow, topClasses, type Incident, type LogFilters } from '$lib/admin/errors';
import { eventParams } from '$lib/admin/event-params';
import type { UsageRow } from '$lib/admin/usage-row';
import { eachDay, shiftDay, type StatsRange } from './stats-range';
import { included, internalState, type UsageRowSource } from './usage-rows';

const CHART_CLASSES = 6;
const TOP_TABLE = 15;
const TIMELINE_LENGTH = 10;

export const parseLogParams = (params: URLSearchParams) => ({
  filters: {
    event: params.get('event') ?? '',
    errorClass: params.get('class') ?? '',
    surface: params.get('surface') ?? '',
    os: params.get('os') ?? '',
    framework: params.get('framework') ?? ''
  } satisfies LogFilters,
  page: Number(params.get('page')) || 1
});

const dayOf = (row: UsageRow) => row.created_at.slice(0, 10);

const distinct = (values: string[]) => [...new Set(values)].sort();

export async function loadErrors(source: UsageRowSource, range: StatsRange, params: URLSearchParams) {
  const length = eachDay(range.from, range.to).length;
  const previousFrom = shiftDay(range.from, -length);
  const rows = (await included(source, await source.errorsSince(previousFrom), params)).filter(isErrorRow);
  const current = collapseFloods(rows.filter((row) => dayOf(row) >= range.from && dayOf(row) <= range.to));
  const previous = collapseFloods(rows.filter((row) => dayOf(row) >= previousFrom && dayOf(row) < range.from));
  const { filters, page } = parseLogParams(params);
  const log = pageLog(current, filters, page, LOG_PAGE_SIZE);

  return {
    totals: { incidents: current.length, events: current.reduce((sum, incident) => sum + incident.count, 0), installs: new Set(current.map((incident) => incident.installId)).size },
    chart: dailyByClass(current, range, CHART_CLASSES),
    classes: topClasses(current, previous).slice(0, TOP_TABLE),
    log: { ...log, rows: log.rows.map(publicRow) },
    filters,
    internal: internalState(params),
    options: optionsOf(current)
  };
}

function optionsOf(incidents: Incident[]) {
  return {
    event: distinct(incidents.map((incident) => incident.event)),
    errorClass: distinct(incidents.map((incident) => incident.errorClass)),
    surface: distinct(incidents.map((incident) => incident.surface)),
    os: distinct(incidents.map((incident) => incident.os)),
    framework: distinct(incidents.map((incident) => incident.framework))
  };
}

export async function loadTimeline(source: UsageRowSource, eventId: string) {
  const around = await source.around(eventId);

  if (!around) {
    return null;
  }

  const events = [...around.before.slice(0, TIMELINE_LENGTH), around.at, ...around.after.slice(0, TIMELINE_LENGTH)]
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((row) => ({ id: row.id, event: row.event, errorClass: row.error_class, at: row.created_at, params: eventParams(row), current: row.id === around.at.id }));

  return { events };
}
