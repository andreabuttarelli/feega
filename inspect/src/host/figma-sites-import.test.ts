import { describe, expect, it } from 'vitest';
import { Check } from '../../../cli/lib/figma-sites/import-site';
import { Verdict } from '../../../cli/lib/figma-sites/report';
import type { Outcome } from '../../../cli/lib/figma-sites/run-import';
import { importFromFigmaSites, verdictMessage, type ImportUi } from './figma-sites-import';

const outcomeOf = (verdict: Verdict): Outcome => ({ verdict, lines: ['routes: 1 found'], report: {} as Outcome['report'] });

function setup(answers: { url?: string; parent?: string }, verdict = Verdict.Passed) {
  const events: string[] = [];
  const requests: unknown[] = [];
  const ui: ImportUi = {
    askUrl: async () => answers.url,
    askParent: async () => answers.parent,
    working: (task) => task((line) => events.push(`say ${line}`)),
    summary: (lines) => events.push(`summary ${lines.join('|')}`),
    done: (done, dir) => events.push(`done ${done} ${dir}`),
    failed: (message) => events.push(`failed ${message}`)
  };
  const run = async (request: unknown) => (requests.push(request), outcomeOf(verdict));
  const open = async (dir: string) => void events.push(`open ${dir}`);

  return { flow: { ui, run: run as never, open }, events, requests };
}

describe('Feega: Import from Figma Sites', () => {
  it('asks for the address and a folder, imports into a folder named after the site, then opens it', async () => {
    const { flow, events, requests } = setup({ url: 'simon.figma.site', parent: '/work' });

    await importFromFigmaSites(flow);

    expect(requests).toEqual([expect.objectContaining({ url: 'https://simon.figma.site/', dir: '/work/simon', check: Check.Run })]);
    expect(events).toEqual(['summary routes: 1 found', 'done passed /work/simon', 'open /work/simon']);
  });

  it('still opens a copy that does not match, and says so', async () => {
    const { flow, events } = setup({ url: 'simon.figma.site', parent: '/work' }, Verdict.Failed);

    await importFromFigmaSites(flow);

    expect(events).toContain('done failed /work/simon');
    expect(events).toContain('open /work/simon');
  });

  it('does nothing when the address or the folder is not given', async () => {
    const noUrl = setup({ parent: '/work' });
    const noFolder = setup({ url: 'simon.figma.site' });

    await importFromFigmaSites(noUrl.flow);
    await importFromFigmaSites(noFolder.flow);

    expect(noUrl.events).toEqual([]);
    expect(noFolder.events).toEqual([]);
    expect(noUrl.requests.length + noFolder.requests.length).toBe(0);
  });

  it('shows why an import failed', async () => {
    const { flow, events } = setup({ url: 'simon.figma.site', parent: '/work' });

    await importFromFigmaSites({ ...flow, run: () => Promise.reject(new Error('/work/simon already has files.')) });

    expect(events).toEqual(['failed /work/simon already has files.']);
  });
});

describe('verdictMessage', () => {
  it('differs for a match, a mismatch and an unchecked copy', () => {
    const messages = [Verdict.Passed, Verdict.Failed, Verdict.Unchecked].map((verdict) => verdictMessage(verdict, '/d'));

    expect(new Set(messages).size).toBe(3);
    expect(messages[1]).toContain('does not match');
  });
});
