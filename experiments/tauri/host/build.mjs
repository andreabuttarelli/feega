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
const TRIPLES = { x64: 'x86_64-pc-windows-msvc', arm64: 'aarch64-pc-windows-msvc' };

rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'bin'), { recursive: true });
cpSync(BUILT, OUT, { recursive: true });
rmSync(join(OUT, 'cli.cjs'), { force: true });

const { version } = JSON.parse(readFileSync(join(BUILT, 'package.json'), 'utf8'));
const binName = OS === 'win32' ? 'feega-host.exe' : 'feega-host';
const outfile = join(OUT, binName);

const bunArgs = [
  'build',
  '--compile',
  '--minify',
  `--target=bun-${BUN_OS}-${ARCH}`,
  '--define', '__dirname=globalThis.feegaHome',
  '--define', `FEEGA_VERSION=${JSON.stringify(version)}`,
  '--external', '@babel/preset-*',
  join(HERE, 'start.js'),
  '--outfile', outfile
];

execFileSync('bun', bunArgs, { stdio: 'inherit' });
execFileSync('node', [join(ROOT, 'scripts/p2p-addon.mjs'), `${OS}-${ARCH}`, OUT], { stdio: 'inherit' });

if (OS === 'win32') {
  execFileSync('rustc', ['--edition', '2021', '--target', TRIPLES[ARCH], '-C', 'opt-level=s', '-C', 'strip=symbols', join(HERE, 'node.rs'), '-o', join(OUT, 'bin/node.exe')], { stdio: 'inherit' });
  for (const name of ['npm', 'npx']) {
    writeFileSync(join(OUT, `bin/${name}.cmd`), `@echo off\r\n"%~dp0node.exe" "%~dp0npm-windows.cjs" ${name} %*\r\n`);
  }
  for (const name of ['leave.js', 'npm-windows.cjs']) {
    copyFileSync(join(HERE, name), join(OUT, 'bin', name));
  }
} else {
  for (const name of ['node', 'npm', 'leave.js']) {
    copyFileSync(join(HERE, name), join(OUT, 'bin', name));
  }
  copyFileSync(join(HERE, 'npm'), join(OUT, 'bin/npx'));
  for (const name of ['node', 'npm', 'npx']) {
    chmodSync(join(OUT, 'bin', name), 0o755);
  }
  if (OS === 'darwin') {
    execFileSync('codesign', ['--force', '--sign', '-', outfile], { stdio: 'inherit' });
  }
}
