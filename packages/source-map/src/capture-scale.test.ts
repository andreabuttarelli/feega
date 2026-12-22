import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { captureTab } from './capture.js';

const win = () => new JSDOM('<!doctype html><body></body>', { pretendToBeVisual: true, url: 'http://localhost/' }).window as unknown as Window;

async function optionsFor(request: object) {
  let seen: Record<string, unknown> = {};
  await captureTab(win(), request, async (_node: Element, options: Record<string, unknown>) => ((seen = options), 'data:image/png;base64,AA'));

  return seen;
}

describe('the density of the picture of a tab', () => {
  it('is the one the editor asks for, so a zoomed board stays sharp', async () => {
    expect(await optionsFor({ scale: 4 })).toMatchObject({ scale: 4 });
  });

  it('is left to the renderer when nothing is asked', async () => {
    expect(await optionsFor({})).not.toHaveProperty('scale');
  });
});

describe('the dev error overlay', () => {
  it('is left out of the picture, its element throws when cloned', async () => {
    const { filter } = (await optionsFor({})) as { filter?: (node: Node) => boolean };
    const doc = win().document;

    expect(filter?.(doc.createElement('vite-error-overlay'))).toBe(false);
    expect(filter?.(doc.createElement('div'))).toBe(true);
  });
});
