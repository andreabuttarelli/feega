import { describe, expect, it } from 'vitest';
import type { ComponentRow } from '../host/component-list';
import { componentPreviews } from './component-previews.svelte';

const row = (name: string): ComponentRow => ({ name, file: `src/${name}.jsx`, folder: '', uses: 0, examples: [] });

function setup(shots: Record<string, string | null> = {}) {
  const shot: string[] = [];
  const saved: [string, string][] = [];
  let paused = false;
  const previews = componentPreviews({
    shoot: async (r) => (shot.push(r.name), shots[r.name] === undefined ? `png-${r.name}` : shots[r.name]),
    save: (r, png) => saved.push([r.name, png]),
    paused: () => paused
  });

  return { previews, shot, saved, pause: (value: boolean) => (paused = value) };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('componentPreviews', () => {
  it('shoots the wanted components one after the other and saves each', async () => {
    const { previews, shot, saved } = setup();

    previews.want(row('A'));
    previews.want(row('B'));
    await settle();

    expect(shot).toEqual(['A', 'B']);
    expect(saved).toEqual([['A', 'png-A'], ['B', 'png-B']]);
    expect(previews.pngOf(row('A'))).toBe('png-A');
  });

  it('does not shoot a component that already has a preview', async () => {
    const { previews, shot } = setup();
    previews.seed([{ file: 'src/A.jsx', png: 'cached' }]);

    previews.want(row('A'));
    await settle();

    expect(shot).toEqual([]);
    expect(previews.pngOf(row('A'))).toBe('cached');
  });

  it('shoots a component once however often it is wanted', async () => {
    const { previews, shot } = setup();

    previews.want(row('A'));
    previews.want(row('A'));
    await settle();
    previews.want(row('A'));
    await settle();

    expect(shot).toEqual(['A']);
  });

  it('marks a component that cannot mount alone and does not retry it', async () => {
    const { previews, shot, saved } = setup({ A: null });

    previews.want(row('A'));
    await settle();
    previews.want(row('A'));
    await settle();

    expect(previews.failed(row('A'))).toBe(true);
    expect(shot).toEqual(['A']);
    expect(saved).toEqual([]);
  });

  it('waits while paused and goes on when resumed', async () => {
    const { previews, shot, pause } = setup();
    pause(true);

    previews.want(row('A'));
    await settle();
    expect(shot).toEqual([]);

    pause(false);
    previews.resume();
    await settle();

    expect(shot).toEqual(['A']);
  });
});
