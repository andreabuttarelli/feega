import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { rendererConfigOf } from '../../launcher/renderer-config.mjs';

const project = (files: string[]) => {
  const root = mkdtempSync(join(tmpdir(), 'feega-renderer-'));
  files.forEach((name) => writeFileSync(join(root, name), ''));
  return root;
};

const RENDERER = { root: '/app/src/renderer' };
const loadElectronVite = async () => ({ resolveConfig: async () => ({ config: { main: {}, preload: {}, renderer: RENDERER } }) });
const neverLoaded = async () => {
  throw new Error('electron-vite must not be loaded');
};

describe('rendererConfigOf', () => {
  it('serves only the renderer of an electron-vite project', async () => {
    expect(await rendererConfigOf(project(['package.json', 'electron.vite.config.ts']), loadElectronVite)).toBe(RENDERER);
  });

  it('leaves a project without electron-vite config to vite', async () => {
    expect(await rendererConfigOf(project(['package.json', 'vite.config.ts']), neverLoaded)).toBeNull();
  });
});
