import { mkdirSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';

const root = new URL('../../packages/share-visitor/src/', import.meta.url);
const out = new URL('../src/generated/', import.meta.url);

const bundle = async (entry) => {
  const { outputFiles } = await build({ entryPoints: [new URL(entry, root).pathname], bundle: true, minify: true, format: 'iife', target: 'es2020', platform: 'browser', write: false, legalComments: 'none' });

  return outputFiles[0].text;
};

export async function buildVisitorAssets() {
  const [loader, worker] = await Promise.all([bundle('loader.entry.ts'), bundle('worker.entry.ts')]);
  mkdirSync(out, { recursive: true });
  const source = `export const LOADER_JS = ${JSON.stringify(loader)};\nexport const WORKER_JS = ${JSON.stringify(worker)};\n`;
  writeFileSync(new URL('visitor-assets.ts', out), source);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await buildVisitorAssets();
}
