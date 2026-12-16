import { describe, expect, it } from 'vitest';
import { APPS, COLLEAGUES, TITLES, App, textOf } from './onboarding-colleagues';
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

  it('gives every app a label and an official icon, but Lovable which has none to use', () => {
    for (const app of Object.values(App).filter((each) => each !== App.Lovable)) {
      expect(APPS[app].label).not.toBe('');
      expect(APPS[app].path).toMatch(/^[Mm]/);
    }
    expect(APPS[App.Lovable].path).toBeNull();
  });

  it('names the design apps the Designer reads', () => {
    expect(appsOf('who')).toEqual([App.Figma, App.Framer, App.Webflow, App.Lovable]);
  });

  it('reads as plain text with the app names in the sentence', () => {
    expect(textOf(COLLEAGUES.find((colleague) => colleague.id === 'growth')!.parts)).toContain('Google Analytics or PostHog');
  });

  it('puts every colleague into the script, with its parts', () => {
    const lines = scriptOf({ facts: { framework: null, pages: 0, fonts: [], colours: 0 }, report: null, provider: true, hurried: false }).lines;

    expect(lines.filter((line) => line.parts).map((line) => line.id)).toEqual(['who', 'developer', 'seo-geo', 'growth']);
  });

  it('presents every colleague with a title, not a bare name', () => {
    expect(TITLES).toEqual({ designer: 'Design lead', developer: 'Lead engineer', 'seo-geo': 'Search and AI visibility specialist', growth: 'Growth lead' });
  });

  it('opens each colleague line with the title', () => {
    const lines = scriptOf({ facts: { framework: null, pages: 0, fonts: [], colours: 0 }, report: null, provider: true, hurried: false }).lines;

    expect(lines.find((line) => line.id === 'developer')!.text).toMatch(/^Lead engineer here\./);
    expect(lines.find((line) => line.id === 'seo-geo')!.text).toMatch(/^Search and AI visibility specialist here\./);
    expect(lines.find((line) => line.id === 'growth')!.text).toMatch(/^Growth lead here\./);
  });
});
