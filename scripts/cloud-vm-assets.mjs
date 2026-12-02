import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { isProcessWorker, patchedName, withFilledReaddir, withRenamedWorker } from './vivari-wasi-patch.mjs';
import { fileURLToPath } from 'node:url';

const VIVARI_ASSETS = fileURLToPath(new URL('../node_modules/@vivari/core/dist/assets', import.meta.url));
const SERVED_AT = fileURLToPath(new URL('../static/assets', import.meta.url));
const SERVICE_WORKER = 'sw.js';
const FEEGA_DIST = fileURLToPath(new URL('../npx/dist', import.meta.url));
const FEEGA_BUNDLE_DIR = fileURLToPath(new URL('../static/cloud-vm', import.meta.url));
const FEEGA_BUNDLE = join(FEEGA_BUNDLE_DIR, 'feega.json');

rmSync(SERVED_AT, { recursive: true, force: true });
cpSync(VIVARI_ASSETS, SERVED_AT, { recursive: true, filter: (path) => !path.endsWith(`/${SERVICE_WORKER}`) });

function patchProcessWorker() {
  const workers = readdirSync(SERVED_AT).filter(isProcessWorker);
  for (const worker of workers) {
    const patched = withFilledReaddir(readFileSync(join(SERVED_AT, worker), 'utf8'));
    writeFileSync(join(SERVED_AT, patchedName(worker)), patched);
    rmSync(join(SERVED_AT, worker));
    for (const other of readdirSync(SERVED_AT).filter((name) => name.endsWith('.js'))) {
      const source = readFileSync(join(SERVED_AT, other), 'utf8');
      writeFileSync(join(SERVED_AT, other), withRenamedWorker(source, worker));
    }
  }
}

patchProcessWorker();

function bundleOf(dir) {
  const files = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
  const pairs = files.map((entry) => {
    const full = join(entry.parentPath, entry.name);
    return [relative(dir, full), readFileSync(full).toString('base64')];
  });

  return Object.fromEntries(pairs);
}

if (!existsSync(FEEGA_DIST)) {
  console.warn('cloud-vm-assets: npx/dist missing, run `npm run build --prefix npx` for the Cloud editor bundle');
  process.exit(0);
}

mkdirSync(FEEGA_BUNDLE_DIR, { recursive: true });
writeFileSync(FEEGA_BUNDLE, JSON.stringify(bundleOf(FEEGA_DIST)));
