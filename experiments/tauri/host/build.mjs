import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../../..');
const BUILT = join(ROOT, 'npx/dist');
const OUT = process.argv[2];
if (!OUT) {
  throw new Error('usage: node build.mjs <out-dir> [arch] [os]');
}

const ARCH = process.argv[3] || (process.arch === 'arm64' ? 'arm64' : 'x64');
const OS = process.argv[4] || (process.platform === 'win32' ? 'win32' : process.platform === 'linux' ? 'linux' : 'darwin');
const BUN_OS = OS === 'win32' ? 'windows' : OS;
const JS_ONLY = process.env.FEEGA_HOST_JS === '1';

rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'bin'), { recursive: true });
cpSync(BUILT, OUT, { recursive: true });
rmSync(join(OUT, 'cli.cjs'), { force: true });

const { version } = JSON.parse(readFileSync(join(BUILT, 'package.json'), 'utf8'));
const binName = OS === 'win32' ? 'feega-host.exe' : 'feega-host';
const outfile = join(OUT, JS_ONLY ? 'feega-host.js' : binName);
const target = JS_ONLY ? 'node' : `bun-${BUN_OS}-${ARCH}`;

const bunArgs = [
  'build',
  ...(JS_ONLY ? [] : ['--compile']),
  '--minify',
  `--target=${target}`,
  '--define', '__dirname=globalThis.feegaHome',
  '--define', `FEEGA_VERSION=${JSON.stringify(version)}`,
  '--external', '@babel/preset-*',
  join(HERE, 'start.js'),
  '--outfile', outfile
];

execFileSync('bun', bunArgs, { stdio: 'inherit' });
execFileSync('node', [join(ROOT, 'scripts/p2p-addon.mjs'), `${OS}-${ARCH}`, OUT], { stdio: 'inherit' });

if (OS === 'win32') {
  const shim = (kind) => `@echo off\r\n"%~dp0..\\feega-host.exe" --feega-bin=${kind} %*\r\n`;
  writeFileSync(join(OUT, 'bin/node.cmd'), shim('node'));
  writeFileSync(join(OUT, 'bin/npm.cmd'), shim('npm'));
  writeFileSync(join(OUT, 'bin/npx.cmd'), shim('npx'));
  copyFileSync(join(HERE, 'leave.js'), join(OUT, 'bin/leave.js'));
} else {
  for (const name of ['node', 'npm', 'leave.js']) {
    copyFileSync(join(HERE, name), join(OUT, 'bin', name));
  }
  copyFileSync(join(HERE, 'npm'), join(OUT, 'bin/npx'));
  for (const name of ['node', 'npm', 'npx']) {
    chmodSync(join(OUT, 'bin', name), 0o755);
  }
  if (!JS_ONLY && OS === 'darwin') {
    execFileSync('codesign', ['--force', '--sign', '-', outfile], { stdio: 'inherit' });
  }
}
