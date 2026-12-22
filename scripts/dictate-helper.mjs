import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inputsHash } from './build-dictate.mjs';

const RELEASE = 'dictation-helper';
const PIN_FILE = fileURLToPath(new URL('./dictation-helper.pin', import.meta.url));

export const Verdict = { Use: 'use', Build: 'build', Swapped: 'swapped' };
const EXIT = { [Verdict.Use]: 0, [Verdict.Build]: 1, [Verdict.Swapped]: 2 };

export const assetOf = (hash) => `dictation-${hash}.tar`;
export const pinLine = (hash, tarSha) => `${hash} ${tarSha}\n`;

export function verdictOf({ hash, pin, tarSha }) {
  const [pinnedHash, pinnedSha] = pin.trim().split(/\s+/);
  if (pinnedHash !== hash || !tarSha) {
    return Verdict.Build;
  }

  return tarSha === pinnedSha ? Verdict.Use : Verdict.Swapped;
}

const shaOf = async (file) => createHash('sha256').update(await readFile(file)).digest('hex');
const readPin = () => readFile(PIN_FILE, 'utf8').catch(() => '');

async function download(hash, dest) {
  const dir = await mkdtemp(join(tmpdir(), 'feega-dictate-dl-'));
  try {
    execFileSync('gh', ['release', 'download', RELEASE, '--pattern', assetOf(hash), '--dir', dir, '--clobber'], { stdio: 'inherit' });
    await copyFile(join(dir, assetOf(hash)), dest);

    return await shaOf(dest);
  } catch {
    return undefined;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function fetchHelper(dest) {
  const hash = await inputsHash();
  const pin = await readPin();
  const tarSha = pin.startsWith(hash) ? await download(hash, dest) : undefined;
  const verdict = verdictOf({ hash, pin, tarSha });
  console.log(`dictation helper ${hash}: ${verdict}`);

  return EXIT[verdict];
}

async function publishHelper(tar) {
  const hash = await inputsHash();
  const dir = await mkdtemp(join(tmpdir(), 'feega-dictate-up-'));
  try {
    const asset = join(dir, assetOf(hash));
    await copyFile(tar, asset);
    execFileSync('gh', ['release', 'upload', RELEASE, asset, '--clobber'], { stdio: 'inherit' });
    await writeFile(PIN_FILE, pinLine(hash, await shaOf(tar)));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }

  return 0;
}

const [, entry, command, file] = process.argv;

if (entry === fileURLToPath(import.meta.url)) {
  const commands = {
    hash: async () => {
      console.log(await inputsHash());

      return 0;
    },
    fetch: () => fetchHelper(file),
    publish: () => publishHelper(file),
  };
  process.exitCode = await commands[command]();
}
