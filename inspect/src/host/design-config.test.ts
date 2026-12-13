import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { addException, driftExceptions } from './design-config';

const project = () => mkdtempSync(join(tmpdir(), 'feega-design-config-'));
const exception = { file: 'src/a.css', context: 'color: #fff;', literal: '#fff' };

describe('design config in .feega/design.json', () => {
  it('has no exceptions before one is written', async () => {
    expect(await driftExceptions(project())).toEqual([]);
  });

  it('persists an exception and reads it back', async () => {
    const root = project();

    await addException(root, exception);

    expect(await driftExceptions(root)).toEqual([exception]);
  });

  it('keeps one entry when the same exception is added twice', async () => {
    const root = project();

    await addException(root, exception);
    await addException(root, exception);

    expect(await driftExceptions(root)).toHaveLength(1);
  });

  it('keeps the other keys of the file', async () => {
    const root = project();
    mkdirSync(join(root, '.feega'));
    writeFileSync(join(root, '.feega/design.json'), JSON.stringify({ other: 1 }));

    await addException(root, exception);

    expect(JSON.parse(readFileSync(join(root, '.feega/design.json'), 'utf8')).other).toBe(1);
  });

  it('reads a broken file as no exceptions', async () => {
    const root = project();
    mkdirSync(join(root, '.feega'));
    writeFileSync(join(root, '.feega/design.json'), '{nope');

    expect(await driftExceptions(root)).toEqual([]);
  });
});
