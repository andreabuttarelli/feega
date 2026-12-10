import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const VIVARI_ASSETS = fileURLToPath(new URL('../node_modules/@vivari/core/dist/assets', import.meta.url));
const SERVED_AT = fileURLToPath(new URL('../static/assets', import.meta.url));
const VERSION_CHARS = 16;
const SERVICE_WORKER = 'sw.js';
const FEEGA_DIST = fileURLToPath(new URL('../npx/dist', import.meta.url));
const FEEGA_BUNDLE_DIR = fileURLToPath(new URL('../static/cloud-vm', import.meta.url));
const FEEGA_BUNDLE = join(FEEGA_BUNDLE_DIR, 'feega.json');

rmSync(SERVED_AT, { recursive: true, force: true });
cpSync(VIVARI_ASSETS, SERVED_AT, { recursive: true, filter: (path) => !path.endsWith(`/${SERVICE_WORKER}`) });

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
const bundle = JSON.stringify(bundleOf(FEEGA_DIST));
writeFileSync(FEEGA_BUNDLE, bundle);
writeFileSync(join(FEEGA_BUNDLE_DIR, 'feega.version'), createHash('sha256').update(bundle).digest('hex').slice(0, VERSION_CHARS));
