import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checkDashboard } from './dashboard-check';
import { dashboardStore } from './dashboard-store';

let root = '';

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'feega-check-'));
  await mkdir(join(root, 'data'), { recursive: true });
  await writeFile(join(root, 'data/leads.json'), '[{"name":"Ada"}]');
});

afterEach(() => rm(root, { recursive: true, force: true }));

const save = (view: unknown) => dashboardStore(root).save('v', view);
const file = (path: string) => ({ kind: 'file', path, format: 'json' });

describe('check a view before showing it', () => {
  it('passes a view whose files are there', async () => {
    await save({ title: 'T', blocks: [{ kind: 'list', label: 'name', source: file('data/leads.json') }] });

    expect(await checkDashboard(root, 'v')).toEqual({ ok: true, cards: 1, findings: [] });
  });

  it('says which card reads a file that is missing', async () => {
    await save({ title: 'T', blocks: [{ kind: 'markdown', text: 'x' }, { kind: 'list', label: 'name', source: file('data/gone.json') }] });

    expect(await checkDashboard(root, 'v')).toMatchObject({ ok: false, findings: [{ card: 1, problem: 'data/gone.json does not exist in the project' }] });
  });

  it('names the env variable a source needs, never a value', async () => {
    await save({ title: 'T', blocks: [{ kind: 'table', source: { kind: 'http', url: 'https://api.example.com/items', secrets: { authorization: { secret: 'ITEMS_KEY', prefix: 'Bearer ' } } } }] });

    expect(await checkDashboard(root, 'v')).toMatchObject({ ok: false, findings: [{ card: 0, problem: 'Needs the env variable ITEMS_KEY. Add its name to .env on this computer, the value stays there' }] });

    await writeFile(join(root, '.env'), 'ITEMS_KEY=abc123456\n');

    expect(await checkDashboard(root, 'v')).toMatchObject({ ok: true });
  });

  it('finds a script that does not compile', async () => {
    await save({ title: 'T', blocks: [{ kind: 'interactive', html: '<b></b>', js: 'function (' }] });

    const checked = await checkDashboard(root, 'v');

    expect(checked.ok).toBe(false);
    expect(checked.findings[0]).toMatchObject({ card: 0 });
    expect(checked.findings[0].problem).toMatch(/^The script of the card does not run: /);
  });

  it('finds a markdown card that points at a missing file', async () => {
    await save({ title: 'T', blocks: [{ kind: 'markdown', path: 'docs/none.md' }] });

    expect(await checkDashboard(root, 'v')).toMatchObject({ ok: false, findings: [{ card: 0, problem: 'docs/none.md does not exist in the project' }] });
  });

  it('says what is wrong with a view that does not parse', async () => {
    await mkdir(join(root, '.feega/views'), { recursive: true });
    await writeFile(join(root, '.feega/views/v.json'), '{"title":"T","blocks":[{"kind":"chart"}]}');

    expect(await checkDashboard(root, 'v')).toMatchObject({ ok: false, cards: 0, findings: [{ card: null }] });
  });

  it('says so when the view is not there', async () => {
    expect(await checkDashboard(root, 'nope')).toEqual({ ok: false, cards: 0, findings: [{ card: null, problem: 'No view named "nope"' }] });
  });
});
