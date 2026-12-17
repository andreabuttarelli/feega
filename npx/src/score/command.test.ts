import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Output } from '../args';
import { runScore } from './command';
import type { Grade } from '../../../packages/site-grade/src/types';

const gradeOf = (score: number, viewport: number): Grade => ({
  url: 'https://a.test/',
  title: 'A',
  viewport,
  score,
  letter: 'B',
  categories: [{ id: 'slop', label: 'AI slop', weight: 30, score: 55, reason: 'some tells', findings: [] }],
  elements: 10
});

const png = Buffer.from('png');

const open = async () => ({
  grade: async (_url: string, viewport: number) => ({ grade: gradeOf(viewport > 400 ? 80 : 60, viewport), shot: png }),
  close: async () => undefined
});

const base = () => ({ url: 'https://a.test/', out: join(mkdtempSync(join(tmpdir(), 'feega-score-')), 'shots') });

describe('npx feega score', () => {
  it('prints the table and writes both screenshots', async () => {
    const lines: string[] = [];
    const args = base();

    const code = await runScore({ ...args, output: Output.Table, say: (line) => lines.push(line), open });

    expect(code).toBe(0);
    expect(lines.join('\n')).toContain('74/100');
    expect(readFileSync(join(args.out, 'desktop.png'))).toEqual(png);
    expect(readFileSync(join(args.out, 'mobile.png'))).toEqual(png);
  });

  it('prints one JSON document with the screenshot paths', async () => {
    const lines: string[] = [];
    const args = base();

    await runScore({ ...args, output: Output.Json, say: (line) => lines.push(line), open });

    const printed = JSON.parse(lines.join('\n'));
    expect(printed.score).toBe(74);
    expect(printed.shots).toEqual({ desktop: join(args.out, 'desktop.png'), mobile: join(args.out, 'mobile.png') });
  });

  it('closes the browser and says why when the page cannot be graded', async () => {
    const lines: string[] = [];
    let closed = false;

    const code = await runScore({
      ...base(),
      output: Output.Table,
      say: (line) => lines.push(line),
      open: async () => ({ grade: () => Promise.reject(new Error('page did not load')), close: async () => void (closed = true) })
    });

    expect(code).toBe(1);
    expect(closed).toBe(true);
    expect(lines).toEqual(['feega: page did not load']);
  });
});
