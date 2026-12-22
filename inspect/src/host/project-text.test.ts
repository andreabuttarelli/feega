import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { classIndex } from './classes';
import { scanComponents } from './component-list';
import { forgetTexts, textDiskReads, textOf } from './project-text';
import { usageIndex } from './usages';

let root = '';

beforeEach(() => {
  forgetTexts();
  root = mkdtempSync(join(tmpdir(), 'feega-text-'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'src/Card.tsx'), 'export function Card(){ return <div className="card">x</div>; }\n');
  writeFileSync(join(root, 'src/App.tsx'), "import { Card } from './Card';\nexport default function App(){ return <Card />; }\n");
  writeFileSync(join(root, 'src/card.css'), '.card{color:red}\n');
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

it('usages, components and classes read each file once', async () => {
  const usages = usageIndex(root);
  await usages.usersOf('src/Card.tsx');
  await scanComponents(root, async (file) => (await usages.usersOf(file)).map((site) => site.file));
  await classIndex(root).snapshot();

  expect(textDiskReads()).toBe(3);
});

it('a changed file is read again', async () => {
  const path = join(root, 'src/card.css');
  await textOf(path);
  writeFileSync(path, '.card{color:blue;margin:0}\n');

  expect(await textOf(path)).toBe('.card{color:blue;margin:0}\n');
  expect(textDiskReads()).toBe(2);
});

it('lists the users of a component in file order', async () => {
  const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  names.forEach((name) => writeFileSync(join(root, `src/${name}.tsx`), "import { Card } from './Card';\nexport const x = <Card />;\n"));

  const sites = await usageIndex(root).usersOf('src/Card.tsx');

  expect(sites.map((site) => site.file)).toEqual(['src/App.tsx', ...names.map((name) => `src/${name}.tsx`)].sort());
});
