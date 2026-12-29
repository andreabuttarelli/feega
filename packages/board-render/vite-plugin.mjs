import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const MODULE = 'virtual:board-render';
const RESOLVED = `\0${MODULE}`;
const HERE = fileURLToPath(new URL('.', import.meta.url));
const NODE_ONLY = /^(node:)?(fs|path|os|url|module|crypto|inspector|perf_hooks|source-map-js)$/;
const RUNTIMES = {
  react: { platform: 'browser' },
  svelte: { platform: 'neutral', mainFields: ['module', 'main'] }
};

const emptyNodeModules = {
  name: 'empty-node-modules',
  setup(api) {
    api.onResolve({ filter: NODE_ONLY }, ({ path }) => ({ path, namespace: 'empty' }));
    api.onLoad({ filter: /.*/, namespace: 'empty' }, () => ({ contents: 'module.exports = {};', loader: 'js' }));
  }
};

async function bundled(entry, options) {
  const built = await build({ absWorkingDir: HERE, entryPoints: [entry], bundle: true, minify: true, write: false, format: 'iife', platform: 'browser', legalComments: 'none', logLevel: 'warning', define: { 'process.env.NODE_ENV': '"production"' }, ...options });

  return built.outputFiles[0].text;
}

async function workerSource() {
  const runtimes = Object.fromEntries(await Promise.all(Object.entries(RUNTIMES).map(async ([name, options]) => [name, await bundled(`src/runtime/${name}.ts`, options)])));

  return bundled('src/worker.ts', { plugins: [emptyNodeModules], loader: { '.css': 'text' }, define: { 'process.env.NODE_ENV': '"production"', __RUNTIMES__: JSON.stringify(runtimes) } });
}

export const boardRender = () => ({
  name: 'board-render',
  resolveId: (id) => (id === MODULE ? RESOLVED : null),
  load: async (id) => (id === RESOLVED ? `export default ${JSON.stringify(await workerSource())};` : null)
});
