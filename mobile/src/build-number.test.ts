import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildNumber } from '../scripts/build-number.mjs';

describe('buildNumber', () => {
  it('is the local date and time as YYYYMMDDHHmm', () => {
    expect(buildNumber(new Date(2026, 11, 23, 9, 5))).toBe('202612230905');
  });
});

describe('the build-number script', () => {
  it('prints the number even when its path has a space', () => {
    const folder = path.join(mkdtempSync(path.join(tmpdir(), 'feega ')), 'my scripts');
    mkdirSync(folder);
    const copy = path.join(folder, 'build-number.mjs');
    copyFileSync(path.resolve(__dirname, '../scripts/build-number.mjs'), copy);

    expect(execFileSync('node', [copy]).toString().trim()).toMatch(/^\d{12}$/);
  });
});
