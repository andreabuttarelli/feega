import { execFileSync } from 'node:child_process';
import { cp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { packagesFor, stageFor, TARGETS } from './p2p-addon.mjs';

const EXTENSION_DIR = fileURLToPath(new URL('../inspect', import.meta.url));
const STAGED = join(EXTENSION_DIR, 'dist');
const VSCE = ['-y', '@vscode/vsce@3'];
const DICTATION_APP = 'Feega Dictation.app';
const DICTATION_BUILT = join(fileURLToPath(new URL('../native/dictation', import.meta.url)), DICTATION_APP);
const DICTATION_STAGED = join(STAGED, 'dictation');
const MAC_TARGET = /^darwin-/;

export function planOf(targets, extra = []) {
  return (targets.length ? targets : Object.keys(TARGETS)).map((target) => {
    packagesFor(target);
    const file = `feega-${target}.vsix`;

    return { target, file, dictation: MAC_TARGET.test(target), args: ['package', '--no-dependencies', '--target', target, '-o', file, ...extra] };
  });
}

async function packageAll(steps) {
  for (const step of steps) {
    await stageFor({ target: step.target, dest: STAGED });
    step.dictation && (await cp(DICTATION_BUILT, join(DICTATION_STAGED, DICTATION_APP), { recursive: true, verbatimSymlinks: true }));
    try {
      execFileSync('npx', [...VSCE, ...step.args], { cwd: EXTENSION_DIR, stdio: 'inherit', shell: process.platform === 'win32' });
    } finally {
      await rm(join(STAGED, 'node_modules'), { recursive: true, force: true });
      await rm(DICTATION_STAGED, { recursive: true, force: true });
    }
  }
}

const SEPARATOR = '--';
const [, entry, ...argv] = process.argv;

if (entry === fileURLToPath(import.meta.url)) {
  const split = argv.indexOf(SEPARATOR);
  const targets = split === -1 ? argv : argv.slice(0, split);
  const extra = split === -1 ? [] : argv.slice(split + 1);

  await packageAll(planOf(targets, extra));
}
