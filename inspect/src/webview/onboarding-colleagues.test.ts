import { describe, expect, it } from 'vitest';
import { APPS, COLLEAGUES, App, textOf } from './onboarding-colleagues';
import { scriptOf } from './onboarding-script';

const appsOf = (id: string) => COLLEAGUES.find((colleague) => colleague.id === id)!.parts.flatMap((part) => (typeof part === 'string' ? [] : [part.app]));

describe('the colleagues table', () => {
  it('names the analytics apps Growth reads', () => {
    expect(appsOf('growth')).toEqual([App.GoogleAnalytics, App.PostHog]);
  });

  it('names Search Console for SEO & GEO and GitHub for Developer', () => {
    expect(appsOf('seo-geo')).toEqual([App.SearchConsole]);
    expect(appsOf('developer')).toEqual([App.GitHub]);
  });

  it('gives every app a label and an official icon', () => {
    for (const app of Object.values(App)) {
      expect(APPS[app].label).not.toBe('');
      expect(APPS[app].path).toMatch(/^M/);
    }
  });

  it('reads as plain text with the app names in the sentence', () => {
    expect(textOf(COLLEAGUES.find((colleague) => colleague.id === 'growth')!.parts)).toContain('Google Analytics or PostHog');
  });

  it('puts every colleague into the script, with its parts', () => {
    const lines = scriptOf({ facts: { framework: null, pages: 0, fonts: [], colours: 0 }, report: null, provider: true, hurried: false }).lines;

    expect(lines.filter((line) => line.parts).map((line) => line.id)).toEqual(['developer', 'seo-geo', 'growth']);
  });
});
