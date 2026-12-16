import { describe, expect, it } from 'vitest';
import { Check } from '../../cli/lib/figma-sites/import-site';
import { Verdict } from '../../cli/lib/figma-sites/report';
import type { Outcome } from '../../cli/lib/figma-sites/run-import';
import { runImportCommand } from './import-command';

const outcomeOf = (verdict: Verdict): Outcome => ({ verdict, lines: ['routes: 1 found'], report: {} as Outcome['report'] });

const base = { url: 'https://a.figma.site/', dir: '/w/a', cwd: '/w', check: Check.Run };

describe('npx feega import', () => {
  it('prints the summary and exits 0 when the copy matches', async () => {
    const lines: string[] = [];

    const code = await runImportCommand({ ...base, say: (line) => lines.push(line), run: async () => outcomeOf(Verdict.Passed) });

    expect(code).toBe(0);
    expect(lines).toEqual(['feega: routes: 1 found']);
  });

  it('exits 1 when the copy does not match, after printing the summary', async () => {
    const lines: string[] = [];

    const code = await runImportCommand({ ...base, say: (line) => lines.push(line), run: async () => outcomeOf(Verdict.Failed) });

    expect(code).toBe(1);
    expect(lines).toContain('feega: routes: 1 found');
  });

  it('exits 0 for a copy that was not checked', async () => {
    expect(await runImportCommand({ ...base, say: () => undefined, run: async () => outcomeOf(Verdict.Unchecked) })).toBe(0);
  });

  it('says why when it could not import and exits 1', async () => {
    const lines: string[] = [];

    const code = await runImportCommand({ ...base, say: (line) => lines.push(line), run: () => Promise.reject(new Error('/w/a already has files. Pick another folder.')) });

    expect(code).toBe(1);
    expect(lines).toEqual(['feega: /w/a already has files. Pick another folder.']);
  });

  it('prefixes progress lines too', async () => {
    const lines: string[] = [];

    await runImportCommand({
      ...base,
      say: (line) => lines.push(line),
      run: async ({ say }) => {
        say('reading');

        return outcomeOf(Verdict.Passed);
      }
    });

    expect(lines[0]).toBe('feega: reading');
  });
});
