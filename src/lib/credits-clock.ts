export enum Zone {
  Local = 'local',
  Utc = 'utc'
}

const ZONE_OPTION: Record<Zone, string | undefined> = { [Zone.Local]: undefined, [Zone.Utc]: 'UTC' };
const ZONE_LABEL: Record<Zone, string> = { [Zone.Local]: '', [Zone.Utc]: ' UTC' };

const dayOf = (ms: number, timeZone: string | undefined) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms);

const hourOf = (ms: number, timeZone: string | undefined) => new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hour12: false }).format(ms);

export function clockOf(untilMs: number, nowMs: number, zone: Zone): string {
  const timeZone = ZONE_OPTION[zone];
  const hour = `${hourOf(untilMs, timeZone)}${ZONE_LABEL[zone]}`;

  return dayOf(untilMs, timeZone) === dayOf(nowMs, timeZone) ? hour : `tomorrow at ${hour}`;
}
