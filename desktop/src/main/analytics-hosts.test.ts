import { describe, expect, it } from 'vitest';
import { countsVisits } from './analytics-hosts';

describe('requests that count a visit', () => {
  it.each([
    'https://us.i.posthog.com/e/',
    'https://eu-assets.i.posthog.com/static/array.js',
    'https://www.googletagmanager.com/gtag/js?id=G-1',
    'https://www.google-analytics.com/g/collect',
    'https://region1.google-analytics.com/g/collect',
    'https://www.clarity.ms/tag/abc',
    'https://c.bing.com/c.gif',
    'https://plausible.io/api/event',
    'https://va.vercel-scripts.com/v1/script.js',
    'https://vitals.vercel-insights.com/v1/vitals',
    'https://api.segment.io/v1/t',
    'https://cdn.mxpnl.com/libs/mixpanel.js'
  ])('counts %s', (url) => {
    expect(countsVisits(url)).toBe(true);
  });

  it.each(['http://127.0.0.1:5173/', 'https://fonts.googleapis.com/css2?family=Inter', 'https://fonts.gstatic.com/s/inter.woff2', 'https://cdn.example.com/app.js', 'https://notposthog.com/x'])('lets %s through', (url) => {
    expect(countsVisits(url)).toBe(false);
  });

  it('lets what is not a url through', () => {
    expect(countsVisits('data:text/html,x')).toBe(false);
    expect(countsVisits('nonsense')).toBe(false);
  });
});
