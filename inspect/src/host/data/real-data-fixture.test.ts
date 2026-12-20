import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BlockKind, parseDashboard } from './dashboard-spec';

const fixture = readFileSync(new URL('../../../test/fixtures/real-data/revenue.json', import.meta.url), 'utf8');

describe('the real data sample view', () => {
  it('is a valid view with sources, row actions, a button and a form', () => {
    const parsed = parseDashboard(fixture);

    expect(parsed.ok).toBe(true);
    const kinds = parsed.ok ? parsed.dashboard.blocks.map((b) => b.kind) : [];
    expect(kinds).toEqual(expect.arrayContaining([BlockKind.Metric, BlockKind.Table, BlockKind.Button, BlockKind.Form]));
  });

  it('holds no secret in the open', () => {
    expect(fixture).not.toMatch(/sk_(live|test)|Bearer [A-Za-z0-9]|"headers"|apiKey/);
  });
});
