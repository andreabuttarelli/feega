import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const TARGETS = {
  'Feega-mac-arm64.app.tar.gz': 'darwin-aarch64',
  'Feega-mac-x64.app.tar.gz': 'darwin-x86_64',
  'Feega-win-x64.exe': 'windows-x86_64',
  'Feega-linux-x64.AppImage': 'linux-x86_64',
  'Feega-linux-x64.deb': 'linux-x86_64-deb'
};
const SIGNATURE = '.sig';
const FEED = 'latest-tauri.json';
const BASE_URL = 'https://github.com/andreabuttarelli/feega/releases/download/desktop-latest/';

export async function tauriManifest({ dir, version, base = BASE_URL }) {
  const files = await readdir(dir);
  const signed = files.filter((name) => name in TARGETS && files.includes(`${name}${SIGNATURE}`)).sort();
  if (signed.length === 0) {
    throw new Error(`no signed update in ${dir}`);
  }

  const platforms = await Promise.all(signed.map(async (name) => [TARGETS[name], { signature: (await readFile(join(dir, `${name}${SIGNATURE}`), 'utf8')).trim(), url: `${base}${name}` }]));

  return { version, platforms: Object.fromEntries(platforms) };
}

const [, entry, dir, version, base] = process.argv;

if (entry === fileURLToPath(import.meta.url)) {
  await writeFile(join(dir, FEED), `${JSON.stringify(await tauriManifest({ dir, version, base }), null, 2)}\n`);
}
