import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parse } from 'svelte/compiler';
import { convert } from '../src/convert.mjs';
import { expr, stmt } from '../src/expr.mjs';
import { Types, F64, STR, vec } from '../src/types.mjs';
import { resolve, cssRules, Theme, utility } from '../src/style.mjs';
import { bloodCheck } from './helper.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'sb-test-'));
const js = (code) => parse(`<script>${code}</script>`, { modern: true }).instance.content.body[0];
const env = { n: F64, name: STR, list: vec(F64) };
const cx = { types: new Types(), locals: new Map(), lookup: (k) => env[k] && { code: `s.${k}`, t: env[k], place: true }, assignable: (k) => k in env };
const e = (code) => expr(js(`(${code})`).expression, cx).code;

test('expressions are translated by type', () => {
  assert.equal(e('n + 1'), '(s.n + 1.0)');
  assert.equal(e('`hi ${name} ${n}`'), '"hi ${s.name} ${kit.num(s.n)}"');
  assert.equal(e('list.length'), 's.list.len().to_f64()');
  assert.equal(e('list.filter((x) => x > n)'), 's.list.filter({ x => (x > s.n) })');
  assert.equal(e('!name'), '!(s.name.len() > 0)');
  assert.throws(() => e('window.innerWidth'), /not defined/);
  assert.throws(() => e('n + missing'), /not defined/);
});
test('statements copy before writing and refuse aliased mutation', () => {
  assert.deepEqual(stmt(js('n++'), cx), ['s.n += 1.0']);
  assert.throws(() => stmt(js('{ const found = list; found.push(1) }'), { ...cx, locals: new Map(), assignable: () => true }), /copy/);
});
test('styles cascade: scoped CSS, then Tailwind, then inline', () => {
  const src = '<style>.a { padding: 4px; color: #f00 } div.a { color: #0f0 } .a:hover { background: #000 }</style>';
  const rules = cssRules(parse(src, { modern: true }).css.children, src, new Theme());
  const { st, bad } = resolve([{ tag: 'div', classes: new Set(['a', 'p-4', 'md:p-8', 'shadow']) }], rules, [{ property: 'padding-left', value: '1px' }], new Theme());
  assert.equal(st.fg, 'kit.rgb(0x00ff00)');
  assert.equal(st.pt, '16.0');
  assert.equal(st.pl, '1.0');
  assert.equal(st.hover_bg, 'kit.rgb(0x000000)');
  assert.deepEqual(bad, ['shadow']);
  assert.equal(utility('w-full', new Theme()).w, '.Fill');
});

const fixture = path.join(import.meta.dirname, 'fixtures/todo');
test('todo fixture converts, reports its gaps and passes blood check', () => {
  const out = tmp();
  const r = convert({ input: fixture, out });
  assert.deepEqual(r.routes, ['/', '/settings']);
  assert.equal(r.gaps.filter((g) => g.kind === 'effect').length, 2);
  const page = fs.readFileSync(path.join(out, 'src/page.blood'), 'utf8');
  for (const g of r.gaps.filter((g) => g.file.endsWith('routes/+page.svelte'))) assert.ok(page.includes(g.id), g.id);
  assert.match(fs.readFileSync(path.join(out, 'HANDOFF.md'), 'utf8'), /localStorage/);
  const check = bloodCheck(out);
  assert.ok(check.ok, check.out);
});
test('re-running does not overwrite edited files', () => {
  const out = tmp();
  convert({ input: fixture, out });
  const file = path.join(out, 'src/page.blood');
  fs.appendFileSync(file, '// mine\n');
  const r = convert({ input: fixture, out });
  assert.deepEqual(r.kept, ['src/page.blood']);
  assert.match(fs.readFileSync(file, 'utf8'), /\/\/ mine/);
  assert.ok(fs.existsSync(file + '.new'));
});
test('unsupported markup still produces code that checks', () => {
  const dir = tmp(), out = tmp();
  fs.writeFileSync(path.join(dir, 'X.svelte'), `<script lang="ts">
    import Icon from 'lucide-svelte';
    let items = $state([{ label: 'a', on: false }]);
    let q = $state('');
    function weird() { window.alert(q); }
  </script>
  <svelte:window onkeydown={weird} />
  {#await q}x{/await}
  <Icon /><svg></svg>
  <button onclick={weird}>Go</button>
  {#each items as it, i}<button onclick={() => (it.on = !it.on)} class:x={it.on}>{it.label} {i}</button><input bind:value={it.label} />{/each}
  {#each items.filter((t) => t.on) as t}<input type="checkbox" bind:checked={t.on} />{/each}
  <style>.x { background: #123456 }</style>`);
  const r = convert({ input: path.join(dir, 'X.svelte'), out });
  for (const kind of ['async', 'asset', 'expr', 'state']) assert.ok(r.gaps.some((g) => g.kind === kind), kind);
  const check = bloodCheck(out);
  assert.ok(check.ok, check.out);
});

test('nothing unsupported disappears without a gap', () => {
  const cases = {
    transition: ['<div transition:fade>x</div>', /Transition/],
    action: ['<div use:tooltip>x</div>', /UseDirective/],
    bindThis: ['<div bind:this={el}>x</div>', /bind:this/],
    html: ['{@html raw}', /HtmlTag/],
    await: ['{#await p}x{/await}', /AwaitBlock/],
    key: ['{#key n}<p>x</p>{/key}', /\{#key\}/],
    snippet: ['<Box>{#snippet head()}x{/snippet}</Box>', /snippet `head`/],
    spread: ['<div {...rest}>x</div>', /spread/],
    modifiers: ['<button on:click|once={go}>x</button>', /modifiers/],
    element: ['<my-widget>x</my-widget>', /my-widget/],
    attribute: ['<p title="hint">x</p>', /title/],
    formAction: ['<form action="?/x"><button>go</button></form>', /action/],
  };
  for (const [name, [markup, note]] of Object.entries(cases)) {
    const dir = tmp(), out = tmp();
    fs.writeFileSync(path.join(dir, 'Box.svelte'), `<script lang="ts">let { children } = $props();</script><div>{@render children?.()}</div>`);
    fs.writeFileSync(path.join(dir, 'A.svelte'), `<script lang="ts">import Box from './Box.svelte';</script>${markup}`);
    const r = convert({ input: dir, out });
    const gap = r.gaps.find((g) => note.test(g.note));
    assert.ok(gap, `${name}: ${JSON.stringify(r.gaps.map((g) => g.note))}`);
    if (['action', 'key', 'spread', 'modifiers', 'formAction'].includes(name)) assert.equal(gap.severity, 'high', name);
  }
});
test('the current route reaches a conditional class', () => {
  const out = tmp();
  convert({ input: fixture, out });
  const layout = fs.readFileSync(path.join(out, 'src/layout.blood'), 'utf8');
  assert.match(layout, /p\.path_ == "\/settings"/);
  assert.match(layout, /fg: st\d+a\.fg/);
});
