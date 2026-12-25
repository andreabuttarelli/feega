import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ARCHIVE = /^Feega-mac-(arm64|x64)\.app\.tar\.gz$/;
const TARGETS = { arm64: 'darwin-aarch64', x64: 'darwin-x86_64' };
const SIGNATURE = '.sig';
const FEED = 'latest-tauri.json';
const BASE_URL = 'https://github.com/andreabuttarelli/feega/releases/download/desktop-latest/';

export async function tauriManifest({ dir, version, base = BASE_URL }) {
  const files = await readdir(dir);
  const signed = files.filter((name) => ARCHIVE.test(name) && files.includes(`${name}${SIGNATURE}`)).sort();
  if (signed.length === 0) {
    throw new Error(`no signed update in ${dir}`);
  }

  const platforms = await Promise.all(signed.map(async (name) => [TARGETS[ARCHIVE.exec(name)[1]], { signature: (await readFile(join(dir, `${name}${SIGNATURE}`), 'utf8')).trim(), url: `${base}${name}` }]));

  return { version, platforms: Object.fromEntries(platforms) };
}

const [, entry, dir, version, base] = process.argv;

if (entry === fileURLToPath(import.meta.url)) {
  await writeFile(join(dir, FEED), `${JSON.stringify(await tauriManifest({ dir, version, base }), null, 2)}\n`);
}
