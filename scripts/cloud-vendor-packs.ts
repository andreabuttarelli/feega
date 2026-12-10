import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const FORK = { url: 'https://github.com/andreabuttarelli/web-runtime.git', ref: 'bd64fc4c0911f69d458724bec84564e240b96940' };

export const PACKS = [
  { file: 'pnpm-pack.bin', script: 'vendor-pnpm.mjs', dirEnv: 'VV_VENDOR_PNPM_DIR' },
  { file: 'yarn-pack.bin', script: 'vendor-yarn.mjs', dirEnv: 'VV_VENDOR_YARN_DIR' },
  { file: 'corepack-pack.bin', script: 'vendor-corepack.mjs', dirEnv: 'VV_VENDOR_COREPACK_DIR' }
];

const SERVED_AT = fileURLToPath(new URL('../static/vendor', import.meta.url));
const STAMP = join(SERVED_AT, '.packs-ref');
const FORK_OUT = ['packages', 'studio', 'public', 'vendor'];
const MB = 1e6;

export const missingPacks = (present: string[]) => PACKS.map(({ file }) => file).filter((file) => !present.includes(file));

const presentIn = (dir: string) => (existsSync(dir) ? readdirSync(dir).filter((name) => statSync(join(dir, name)).size > 0) : []);

const stampedRef = () => (existsSync(STAMP) ? readFileSync(STAMP, 'utf-8').trim() : '');

const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, stdio: 'inherit' });

function checkoutFork(dir: string) {
  mkdirSync(dir, { recursive: true });
  if (!existsSync(join(dir, '.git'))) {
    git(dir, 'init', '-q');
  }
  git(dir, 'fetch', '--depth', '1', '-q', FORK.url, FORK.ref);
  git(dir, 'checkout', '-q', '--force', 'FETCH_HEAD');
}

function build() {
  const work = join(tmpdir(), `feega-vivari-${FORK.ref.slice(0, 12)}`);
  checkoutFork(work);
  mkdirSync(SERVED_AT, { recursive: true });
  for (const { file, script, dirEnv } of PACKS) {
    execFileSync('node', [join(work, 'scripts', script), '--force'], { cwd: work, stdio: 'inherit', env: { ...process.env, [dirEnv]: join(tmpdir(), 'feega-vivari-tools', file) } });
    copyFileSync(join(work, ...FORK_OUT, file), join(SERVED_AT, file));
  }
  writeFileSync(STAMP, `${FORK.ref}\n`);
}

function main() {
  if (!missingPacks(presentIn(SERVED_AT)).length && stampedRef() === FORK.ref) {
    console.log('cloud-vendor-packs: up to date');
    return;
  }

  try {
    build();
  } catch (error) {
    console.error(`cloud-vendor-packs: building the packs from ${FORK.url} at ${FORK.ref} failed: ${error instanceof Error ? error.message : error}`);
    process.exit(1);
  }

  const missing = missingPacks(presentIn(SERVED_AT));
  if (missing.length) {
    console.error(`cloud-vendor-packs: missing after the build: ${missing.join(', ')}`);
    process.exit(1);
  }

  for (const { file } of PACKS) {
    console.log(`cloud-vendor-packs: ${file} ${(statSync(join(SERVED_AT, file)).size / MB).toFixed(1)} MB`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}
