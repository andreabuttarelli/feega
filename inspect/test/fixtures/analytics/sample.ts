const DAY = 86_400_000;
const DAYS = 90;
const CHANNELS = ['search', 'social', 'direct', 'email'];
const DEVICES = ['desktop', 'phone', 'tablet'];
const PAGES = ['/', '/pricing', '/docs', '/blog', '/download'];
const COHORTS = 6;
const PERIODS = 5;
const RETENTION = [1, 0.62, 0.45, 0.36, 0.3];

type Event = { day: string; channel: string; device: string; page: string; event: string; value: number };

const pick = <T>(items: T[], seed: number) => items[Math.abs(Math.floor(Math.sin(seed) * 10_000)) % items.length];

export function sampleEvents(now: number): Event[] {
  const events: Event[] = [];
  for (let ago = DAYS - 1; ago >= 0; ago--) {
    const day = new Date(now - ago * DAY).toISOString().slice(0, 10);
    const growth = 1 + (DAYS - ago) / DAYS;
    const visits = Math.round(14 * growth + (ago % 7 < 2 ? -5 : 4));
    for (let i = 0; i < visits; i++) {
      const seed = ago * 97 + i;
      events.push({ day, channel: pick(CHANNELS, seed), device: pick(DEVICES, seed * 3), page: pick(PAGES, seed * 7), event: 'visit', value: 0 });
    }
    for (let i = 0; i < Math.round(visits / 5); i++) {
      const seed = ago * 131 + i;
      events.push({ day, channel: pick(CHANNELS, seed), device: pick(DEVICES, seed * 3), page: '/pricing', event: 'signup', value: 0 });
    }
    for (let i = 0; i < Math.round(visits / 20); i++) {
      const seed = ago * 151 + i;
      events.push({ day, channel: pick(CHANNELS, seed), device: pick(DEVICES, seed * 3), page: '/download', event: 'paid', value: 19 + (seed % 3) * 10 });
    }
  }

  return events;
}

export const sampleCohorts = () =>
  Array.from({ length: COHORTS }, (_, cohort) => Array.from({ length: Math.min(PERIODS, COHORTS - cohort) }, (_, n) => ({ week: `Week ${cohort + 1}`, n, active: Math.round((120 - cohort * 6) * RETENTION[n]) }))).flat();

const csv = (rows: Record<string, string | number>[]) => [Object.keys(rows[0]).join(','), ...rows.map((row) => Object.values(row).join(','))].join('\n');

export const eventsCsv = (now: number) => csv(sampleEvents(now));
export const cohortsCsv = () => csv(sampleCohorts());
