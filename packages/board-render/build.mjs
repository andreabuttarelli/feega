import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const NODE_ONLY = /^(node:)?(fs|path|os|url|module|crypto|inspector|perf_hooks|source-map-js)$/;

const emptyNodeModules = {
  name: 'empty-node-modules',
  setup(api) {
    api.onResolve({ filter: NODE_ONLY }, ({ path }) => ({ path, namespace: 'empty' }));
    api.onLoad({ filter: /.*/, namespace: 'empty' }, () => ({ contents: 'module.exports = {};', loader: 'js' }));
  }
};

export async function buildBoardRender(outdir) {
  const shared = { absWorkingDir: HERE, bundle: true, minify: true, platform: 'browser', outdir, legalComments: 'none', logLevel: 'warning', define: { 'process.env.NODE_ENV': '"production"' }, plugins: [emptyNodeModules] };
  await build({ ...shared, entryPoints: { 'runtime-react': 'src/runtime/react.ts', 'runtime-svelte': 'src/runtime/svelte.ts', 'runtime-posts': 'src/runtime/posts.ts' }, format: 'iife' });
  await build({ ...shared, entryPoints: { worker: 'src/worker.ts' }, format: 'esm', splitting: true, chunkNames: 'chunk-[hash]', loader: { '.css': 'text' } });
}
