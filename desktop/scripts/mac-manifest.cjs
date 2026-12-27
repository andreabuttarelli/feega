const { createHash } = require('node:crypto');
const { readdirSync, readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const DOWNLOADS = 'https://github.com/andreabuttarelli/feega/releases/download/';
const BASE_URL = `${DOWNLOADS}desktop-latest/`;
const FRAGMENT = /^latest-mac-(arm64|x64)\.json$/;
const ZIP = /^Feega-mac-(arm64|x64)\.zip$/;
const TAURI_CONFIG = join(__dirname, '..', '..', 'experiments', 'tauri', 'tauri.release.conf.json');
const [mode, dir, current] = process.argv.slice(2);

const fragments = () => {
  const version = JSON.parse(readFileSync(join(__dirname, '..', 'package.json'), 'utf8')).version;
  for (const name of readdirSync(dir).filter((file) => ZIP.test(file))) {
    const arch = ZIP.exec(name)[1];
    const sha512 = createHash('sha512').update(readFileSync(join(dir, name))).digest('base64');
    writeFileSync(join(dir, `latest-mac-${arch}.json`), JSON.stringify({ version, arch, url: `${BASE_URL}${name}`, sha512 }));
  }
};

const merged = () => {
  const parts = readdirSync(dir).filter((file) => FRAGMENT.test(file)).map((file) => JSON.parse(readFileSync(join(dir, file), 'utf8')));
  const version = parts[0].version;
  const files = Object.fromEntries(parts.filter((part) => part.version === version).map((part) => [part.arch, { url: part.url, sha512: part.sha512 }]));
  return { version, files };
};

const write = (feed) => writeFileSync(join(dir, 'latest-mac.json'), JSON.stringify(feed, null, 2));

const kept = ({ version, files }) => {
  const lasting = `${DOWNLOADS}desktop-v${version}/`;
  const moved = Object.entries(files).map(([arch, file]) => [arch, { ...file, url: file.url.replace(BASE_URL, lasting) }]);
  return { version, files: Object.fromEntries(moved) };
};

const bridge = () => {
  const { minimumSystemVersion } = JSON.parse(readFileSync(TAURI_CONFIG, 'utf8')).bundle.macOS;
  const next = { minimumSystemVersion, ...merged() };
  write({ ...kept(JSON.parse(readFileSync(current, 'utf8'))), next });
};

const MODES = { fragments, merge: () => write(merged()), bridge };

MODES[mode]();
