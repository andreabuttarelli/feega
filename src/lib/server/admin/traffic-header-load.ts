import type { DayWindow } from './traffic-header';
import { TrafficStatus, type TrafficResult, type TrafficRow, type TrafficSource } from './traffic-vercel';

export type HeaderReads = { daily: TrafficRow[][]; current: TrafficRow[][]; previous: TrafficRow[][] };

const START_OF_DAY = 'T00:00:00.000Z';
const END_OF_DAY = 'T23:59:59.999Z';
const TOTAL_DIM = 'deviceType';

const rowsOf = (results: TrafficResult[]) => results.flatMap((result) => (result.status === TrafficStatus.Ok ? [result.rows] : []));

export async function readHeader(source: TrafficSource, projectIds: string[], current: DayWindow, previous: DayWindow): Promise<HeaderReads> {
  const window = (by: 'day' | typeof TOTAL_DIM, span: DayWindow) =>
    Promise.all(projectIds.map((projectId) => source.visits({ projectId, by, since: `${span.from}${START_OF_DAY}`, until: `${span.to}${END_OF_DAY}` })));

  const [daily, now, before] = await Promise.all([window('day', current), window(TOTAL_DIM, current), window(TOTAL_DIM, previous)]);

  return { daily: rowsOf(daily), current: rowsOf(now), previous: rowsOf(before) };
}
