import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DriftKind, LinkAction, detachedButtons, linkColours, unlinkedColours } from './unlinked';

function project() {
  const root = mkdtempSync(join(tmpdir(), 'unlinked-'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'package.json'), '{}');
  writeFileSync(join(root, 'src/app.css'), ':root { --white: #fff; }\n.a { color: #ffffff; }\n');
  writeFileSync(join(root, 'src/Hero.svelte'), '<p style="color: white">x</p>\n');

  return root;
}

const text = (root: string, path: string) => readFileSync(join(root, path), 'utf8');

describe('unlinked colours for an agent', () => {
  it('lists the style drift of the project folder with places', async () => {
    const report = await unlinkedColours(project());

    expect(report.total).toBe(2);
    expect(report.styles[0]).toMatchObject({ token: '--white', value: '#fff', count: 2 });
    expect(report.styles[0].occurrences.map((o) => `${o.file}:${o.line} ${o.literal} -> ${o.replacement}`).sort()).toEqual(['src/Hero.svelte:1 white -> var(--white)', 'src/app.css:2 #ffffff -> var(--white)']);
  });

  it('links every occurrence of a style on disk', async () => {
    const root = project();

    const out = await linkColours(root, { token: '--white', action: LinkAction.Link });

    expect(out).toEqual({ ok: true, changed: 2 });
    expect(text(root, 'src/app.css')).toBe(':root { --white: #fff; }\n.a { color: var(--white); }\n');
    expect(text(root, 'src/Hero.svelte')).toBe('<p style="color: var(--white)">x</p>\n');
  });

  it('links the occurrences of one file only', async () => {
    const root = project();

    await linkColours(root, { file: 'src/app.css', action: LinkAction.Link });

    expect(text(root, 'src/Hero.svelte')).toBe('<p style="color: white">x</p>\n');
    expect(text(root, 'src/app.css')).toContain('var(--white)');
  });

  it('records an exception that keeps the occurrence out of the report', async () => {
    const root = project();

    await linkColours(root, { file: 'src/Hero.svelte', action: LinkAction.Except });

    expect(text(root, 'src/Hero.svelte')).toBe('<p style="color: white">x</p>\n');
    expect((await unlinkedColours(root)).total).toBe(1);
    expect(JSON.parse(text(root, '.feega/design.json')).driftExceptions).toHaveLength(1);
  });

  it('says so when there is nothing to link', async () => {
    expect(await linkColours(project(), { token: '--none', action: LinkAction.Link })).toEqual({ ok: false, reason: 'no unlinked colour matches' });
  });
});

describe('text styles and buttons for an agent', () => {
  function textProject() {
    const root = mkdtempSync(join(tmpdir(), 'unlinked-text-'));
    mkdirSync(join(root, 'src/lib'), { recursive: true });
    writeFileSync(join(root, 'package.json'), '{}');
    writeFileSync(join(root, 'src/app.css'), '@theme {\n  --text-lg: 1.125rem;\n}\n');
    writeFileSync(join(root, 'src/T.svelte'), '<h2 style="font-size: 18px; font-weight: 600">a</h2>\n<Button>a</Button><Button>b</Button><button>c</button>\n');

    return root;
  }

  it('lists and links text written by hand', async () => {
    const root = textProject();

    expect((await unlinkedColours(root, DriftKind.Text)).styles[0]).toMatchObject({ token: 'text-lg', count: 1 });
    await linkColours(root, { kind: DriftKind.Text, token: 'text-lg', action: LinkAction.Link });

    expect(text(root, 'src/T.svelte')).toContain('font-size: var(--text-lg)');
  });

  it('lists the buttons that skip the shared one', async () => {
    const report = await detachedButtons(textProject());

    expect(report.reference).toMatchObject({ name: 'Button', uses: 2 });
    expect(report.detached.map((d) => [d.file, d.line, d.tag])).toEqual([['src/T.svelte', 2, 'button']]);
  });
});
