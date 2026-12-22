const VISIT_COUNTERS = [
  'posthog.com',
  'googletagmanager.com',
  'google-analytics.com',
  'analytics.google.com',
  'doubleclick.net',
  'clarity.ms',
  'c.bing.com',
  'plausible.io',
  'vercel-scripts.com',
  'vercel-insights.com',
  'segment.io',
  'segment.com',
  'mxpnl.com',
  'mixpanel.com',
  'hotjar.com',
  'fullstory.com',
  'amplitude.com',
  'sentry.io',
  'fathom.com',
  'umami.is'
];

const underHost = (host: string, root: string) => host === root || host.endsWith(`.${root}`);

export function countsVisits(raw: string): boolean {
  if (!URL.canParse(raw)) {
    return false;
  }
  const { hostname } = new URL(raw);

  return VISIT_COUNTERS.some((root) => underHost(hostname, root));
}
