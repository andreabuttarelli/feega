import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyPlan, createVariant, listVariants, overrideOf, writeOverride } from './variants-store.ts';

const CSS = 'src/App.module.css';

const STYLE = ['.title {', '  font-size: 20px;', '}', '', '.card {', '  border-radius: 4px;', '}', '', '.footer {', '  color: gray;', '}', ''].join('\n');

const bolder = STYLE.replace('20px', '48px');
const softer = STYLE.replace('4px', '16px');
const darker = STYLE.replace('gray', 'black');

function project(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'variants-merge-'));
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), body);
  }

  return root;
}

async function proposed(root: string, name: string, content: string, file = CSS): Promise<string> {
  const made = await createVariant(root, { name, routes: ['/'] });
  await writeOverride(root, made.id, file, content);

  return made.id;
}

async function accept(root: string, id: string): Promise<boolean> {
  const plan = await applyPlan(root, id);
  if (plan.ok) {
    plan.changes.forEach((c) => writeFileSync(join(root, c.path), c.after));
  }

  return plan.ok;
}

const textOf = (root: string, file = CSS) => readFileSync(join(root, file), 'utf8');

describe('a proposal is a change from a known base, not a copy of the file', () => {
  it('two proposals from one base in different places both land', async () => {
    const root = project({ [CSS]: STYLE });
    const first = await proposed(root, 'Bolder', bolder);
    const second = await proposed(root, 'Softer', softer);

    expect(await accept(root, first)).toBe(true);
    expect(await accept(root, second)).toBe(true);

    expect(textOf(root)).toBe(STYLE.replace('20px', '48px').replace('4px', '16px'));
  });

  it('three proposals from one base all land, in any order', async () => {
    const root = project({ [CSS]: STYLE });
    const ids = [await proposed(root, 'a', bolder), await proposed(root, 'b', softer), await proposed(root, 'c', darker)];

    for (const id of [ids[2], ids[0], ids[1]]) {
      expect(await accept(root, id)).toBe(true);
    }

    expect(textOf(root)).toBe(STYLE.replace('20px', '48px').replace('4px', '16px').replace('gray', 'black'));
  });

  it('the plan of the second proposal holds only its own change', async () => {
    const root = project({ [CSS]: STYLE });
    const first = await proposed(root, 'Bolder', bolder);
    const second = await proposed(root, 'Softer', softer);
    await accept(root, first);

    const plan = await applyPlan(root, second);

    expect(plan).toMatchObject({ ok: true });
    expect(plan.ok && plan.changes[0].before).toBe(bolder);
    expect(plan.ok && plan.changes[0].after).toBe(bolder.replace('4px', '16px'));
  });

  it('the variant itself is carried onto the new page, so its preview and its lines are right', async () => {
    const root = project({ [CSS]: STYLE });
    const first = await proposed(root, 'Bolder', bolder);
    const second = await proposed(root, 'Softer', softer);
    await accept(root, first);

    await applyPlan(root, second);

    expect(await overrideOf(root, second, CSS)).toBe(bolder.replace('4px', '16px'));
  });

  it('keeps a hand edit made after the proposal, in another place', async () => {
    const root = project({ [CSS]: STYLE });
    const id = await proposed(root, 'Bolder', bolder);
    writeFileSync(join(root, CSS), darker);

    expect(await accept(root, id)).toBe(true);

    expect(textOf(root)).toBe(STYLE.replace('20px', '48px').replace('gray', 'black'));
  });

  it('refuses when a hand edit touched the same lines, and leaves the file alone', async () => {
    const root = project({ [CSS]: STYLE });
    const id = await proposed(root, 'Bolder', bolder);
    const mine = STYLE.replace('20px', '24px');
    writeFileSync(join(root, CSS), mine);

    expect(await applyPlan(root, id)).toEqual({ ok: false, conflicts: [CSS] });
    expect(textOf(root)).toBe(mine);
  });

  it('refuses when two proposals changed the same lines', async () => {
    const root = project({ [CSS]: STYLE });
    const first = await proposed(root, 'Bolder', bolder);
    const second = await proposed(root, 'Huge', STYLE.replace('20px', '72px'));
    await accept(root, first);

    expect(await applyPlan(root, second)).toEqual({ ok: false, conflicts: [CSS] });
    expect(textOf(root)).toBe(bolder);
  });

  it('refuses when the file was deleted or renamed since', async () => {
    const root = project({ [CSS]: STYLE });
    const id = await proposed(root, 'Bolder', bolder);
    rmSync(join(root, CSS));
    writeFileSync(join(root, 'src/App.css'), STYLE);

    expect(await applyPlan(root, id)).toEqual({ ok: false, conflicts: [CSS] });
  });

  it('a proposal that leaves a file as it was never takes back what others did', async () => {
    const root = project({ [CSS]: STYLE, 'src/Other.css': 'a\n' });
    const made = await createVariant(root, { name: 'Other', routes: ['/'] });
    await writeOverride(root, made.id, CSS, STYLE);
    await writeOverride(root, made.id, 'src/Other.css', 'b\n');
    writeFileSync(join(root, CSS), bolder);

    expect(await accept(root, made.id)).toBe(true);

    expect(textOf(root)).toBe(bolder);
    expect(textOf(root, 'src/Other.css')).toBe('b\n');
  });

  it('applies a new file, and refuses one that appeared meanwhile', async () => {
    const root = project({});
    const id = await proposed(root, 'New', 'x\n', 'src/New.css');
    expect(await applyPlan(root, id)).toMatchObject({ ok: true });

    mkdirSync(join(root, 'src'), { recursive: true });
    writeFileSync(join(root, 'src/New.css'), 'mine\n');

    expect(await applyPlan(root, id)).toEqual({ ok: false, conflicts: ['src/New.css'] });
  });

  it('a file the proposal never touched is not looked at', async () => {
    const root = project({ [CSS]: STYLE, 'src/Other.css': 'a\n' });
    const id = await proposed(root, 'Bolder', bolder);
    writeFileSync(join(root, 'src/Other.css'), 'changed behind its back\n');

    expect(await accept(root, id)).toBe(true);
  });

  it('a proposal saved before bases were kept applies only on the exact file it began from', async () => {
    const root = project({ [CSS]: STYLE });
    const id = await proposed(root, 'Old', bolder);
    rmSync(join(root, '.feega/variants', id, 'base'), { recursive: true, force: true });

    expect(await applyPlan(root, id)).toMatchObject({ ok: true });

    writeFileSync(join(root, CSS), darker);

    expect(await applyPlan(root, id)).toEqual({ ok: false, conflicts: [CSS] });
    expect((await listVariants(root))[0].base[CSS]).toBeTruthy();
  });

  it('treats the base as unknown when the file moved after the variant was created', async () => {
    const root = project({ [CSS]: STYLE });
    const made = await createVariant(root, { name: 'Late', routes: ['/'] });
    writeFileSync(join(root, CSS), bolder);
    const later = new Date(Date.now() + 5000);
    utimesSync(join(root, CSS), later, later);

    await writeOverride(root, made.id, CSS, softer);

    expect(await applyPlan(root, made.id)).toEqual({ ok: false, conflicts: [CSS] });
    expect(textOf(root)).toBe(bolder);
  });

  it('still applies a file nobody touched since the variant was created', async () => {
    const root = project({ [CSS]: STYLE });
    const made = await createVariant(root, { name: 'Calm', routes: ['/'] });
    await writeOverride(root, made.id, CSS, softer);

    expect(await applyPlan(root, made.id)).toMatchObject({ ok: true });
  });
});
