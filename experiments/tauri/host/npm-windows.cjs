const { execFileSync, spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } = require('node:fs');
const { homedir } = require('node:os');
const { dirname, join } = require('node:path');

const VERSION = '11.13.0';
const SUM = '7119a16a0843580d65160977520e3f5710c974f04afd4fad36d9eb97d917ba716a856c35c78c4be6dc64367eeaccfb957ef5ce997ca31e9330b2e936ba2b1b92';
const URL_OF_NPM = `https://registry.npmjs.org/npm/-/npm-${VERSION}.tgz`;

async function fetchNpm({ url, sum, kept }) {
  const response = await fetch(url).catch(() => null);
  if (!response?.ok) {
    throw new Error('network: npm could not be downloaded');
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  if (createHash('sha512').update(bytes).digest('hex') !== sum) {
    throw new Error('the npm download is damaged');
  }

  mkdirSync(dirname(kept), { recursive: true });
  const fresh = mkdtempSync(`${kept}.`);
  try {
    writeFileSync(join(fresh, 'npm.tgz'), bytes);
    execFileSync('tar', ['-xzf', 'npm.tgz'], { cwd: fresh });
    renameSync(join(fresh, 'package'), kept);
  } finally {
    rmSync(fresh, { recursive: true, force: true });
  }
}

async function run(tool, args) {
  const kept = join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'feega', `npm-${VERSION}`);
  if (!existsSync(kept)) {
    await fetchNpm({ url: URL_OF_NPM, sum: SUM, kept });
  }
  const done = spawnSync(join(__dirname, 'node.exe'), [join(kept, 'bin', `${tool}-cli.js`), ...args], { stdio: 'inherit' });

  process.exit(done.status ?? 1);
}

exports.fetchNpm = fetchNpm;

if (require.main === module) {
  run(process.argv[2], process.argv.slice(3)).catch((problem) => {
    console.error(problem.message);
    process.exit(1);
  });
}
