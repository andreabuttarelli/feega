import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { injectSource } from '../../source-map/src/inject';
import type { Row, Tree } from './frame-tree';
import { readSvelteTree, readVueTree, type SvelteCompiler, type VueCompiler } from './frame-tree-sfc';

const load = createRequire(import.meta.url);
const svelte = load('svelte/compiler') as SvelteCompiler;
const vue = load('@vue/compiler-sfc') as VueCompiler;

const SVELTE_FILE = '.feega/boards/launch/post.svelte';
const VUE_FILE = '.feega/boards/launch/post.vue';

const SVELTE = `<div style="display: flex; flex-direction: column; position: relative;">
  <h1 class="hero-title">Headline</h1>
  {#if true}
    <p aria-label="Support">One line</p>
  {/if}
  <img alt="Cover" src="/a.png" />
</div>
`;

const VUE = `<template>
  <div style="display: flex; flex-direction: column; position: relative;">
    <h1 class="hero-title">Headline</h1>
    <p aria-label="Support">One line</p>
    <img alt="Cover" src="/a.png" />
  </div>
</template>
`;

const rowsOf = (tree: Tree): Row[] => {
  expect(tree.ok).toBe(true);

  return (tree as Extract<Tree, { ok: true }>).rows;
};

const flat = (rows: Row[]): Row[] => rows.flatMap((row) => [row, ...flat(row.children)]);

const positions = (rows: Row[]): string[] => flat(rows).map((row) => `${row.source!.file}:${row.source!.line}:${row.source!.col}`).sort();

const stamps = (code: string, file: string): string[] => [...injectSource(code, file)!.matchAll(/data-feega-src="([^"]+)"/g)].map((one) => one[1]).sort();

describe('svelte frame to tree', () => {
  it('names every element like the page editor Layers does', () => {
    const [root] = rowsOf(readSvelteTree(SVELTE, SVELTE_FILE, svelte));

    expect(root).toMatchObject({ name: 'Stack', tag: 'div', display: 'flex', direction: 'column', position: 'relative' });
    expect(root.children.map((row) => [row.name, row.tag])).toEqual([
      ['Headline', 'h1'],
      ['One line', 'p'],
      ['Cover', 'img']
    ]);
  });

  it('gives each row the position the dev plugin stamps on the DOM', () => {
    expect(positions(rowsOf(readSvelteTree(SVELTE, SVELTE_FILE, svelte)))).toEqual(stamps(SVELTE, SVELTE_FILE));
  });

  it('answers a broken file with a reason', () => {
    expect(readSvelteTree('<div><h1>x</div', SVELTE_FILE, svelte)).toMatchObject({ ok: false });
  });

  it('says so when the project has no Svelte compiler', () => {
    expect(readSvelteTree(SVELTE, SVELTE_FILE, null)).toMatchObject({ ok: false });
  });
});

describe('vue frame to tree', () => {
  it('names every element like the page editor Layers does', () => {
    const [root] = rowsOf(readVueTree(VUE, VUE_FILE, vue));

    expect(root).toMatchObject({ name: 'Stack', tag: 'div', display: 'flex', direction: 'column', position: 'relative' });
    expect(root.children.map((row) => [row.name, row.tag])).toEqual([
      ['Headline', 'h1'],
      ['One line', 'p'],
      ['Cover', 'img']
    ]);
  });

  it('gives each row the position the dev plugin stamps on the DOM', () => {
    expect(positions(rowsOf(readVueTree(VUE, VUE_FILE, vue)))).toEqual(stamps(VUE, VUE_FILE));
  });

  it('answers a file without a template with no rows', () => {
    expect(rowsOf(readVueTree('<script setup></script>', VUE_FILE, vue))).toEqual([]);
  });

  it('says so when the project has no Vue compiler', () => {
    expect(readVueTree(VUE, VUE_FILE, null)).toMatchObject({ ok: false });
  });
});
