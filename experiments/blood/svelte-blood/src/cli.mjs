#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { convert } from './convert.mjs';

const USAGE = 'usage: svelte-blood convert <input> --out DIR | check DIR | sync DIR | run DIR --target desktop|web|mobile | report DIR';
const [cmd, ...args] = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(n); return i < 0 ? undefined : args.splice(i, 2)[1]; };
const out = flag('--out'), target = flag('--target');
const dir = args[0];
const stage = () => import('./stage.mjs');

function openGaps(dir) {
  const src = path.join(dir, 'src');
  const ids = new Set();
  for (const f of fs.readdirSync(src).filter((f) => f.endsWith('.blood'))) for (const m of fs.readFileSync(path.join(src, f), 'utf8').matchAll(/\/\/ (SB-\d+)/g)) ids.add(m[1]);
  return [...ids].sort();
}
const manifest = (dir) => JSON.parse(fs.readFileSync(path.join(dir, '.svelte-blood/manifest.json'), 'utf8'));

if (!dir || !['convert', 'check', 'sync', 'run', 'report'].includes(cmd) || (cmd === 'convert' && !out)) {
  console.error(USAGE);
  process.exit(2);
}
if (cmd === 'convert') {
  const r = convert({ input: dir, out });
  const high = r.gaps.filter((g) => g.severity === 'high').length;
  console.log(`${r.files.length} files in ${r.out}; ${r.gaps.length} gaps (${high} high)`);
  for (const f of r.kept) console.log(`kept your edited ${f}; new output is in ${f}.new`);
} else if (cmd === 'report') {
  const open = new Set(openGaps(dir));
  for (const g of manifest(dir).gaps) console.log(`${g.id} ${open.has(g.id) ? 'open  ' : 'closed'} ${g.severity.padEnd(4)} ${g.kind.padEnd(9)} ${g.file}:${g.line} ${g.note}`);
} else if (cmd === 'check') {
  const r = await (await stage()).check(dir);
  for (const [t, x] of Object.entries(r.targets)) console.log(`${t}: ${x.ok ? 'ok' : `FAIL\n${x.output.slice(-4000)}`}`);
  const open = openGaps(dir);
  console.log(`${open.length} open gaps${open.length ? ': ' + open.join(' ') : ''}`);
  if (!r.ok) process.exit(1);
} else if (cmd === 'sync') {
  await (await stage()).sync(dir);
} else {
  await (await stage()).run(dir, target ?? 'desktop');
}
