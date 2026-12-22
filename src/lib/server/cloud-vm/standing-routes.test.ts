import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROUTES = 'src/routes/api/cloud';

const filesOf = (dir: string): string[] => readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? filesOf(join(dir, name)) : [join(dir, name)]));

const EXEMPT = ['sandbox/activity/+server.ts', 'sandbox/stop/+server.ts'];

describe('the Cloud routes a team that cannot edit may still call', () => {
  it('are only the ones that stop or keep a machine honest', () => {
    const exempt = filesOf(ROUTES)
      .filter((file) => file.endsWith('+server.ts') && readFileSync(file, 'utf8').includes('Standing.Exempt'))
      .map((file) => file.replace(`${ROUTES}/`, ''))
      .sort();

    expect(exempt).toEqual(EXEMPT);
  });
});
