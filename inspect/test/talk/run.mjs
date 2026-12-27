import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { makeFixtures } from './make-fixtures.mjs';
import { buildPlayHelper } from './play-helper.mjs';

const work = process.argv[2] ?? mkdtempSync(join(tmpdir(), 'feega-talk-'));
const helper = join(work, 'dictate-play');
const manifest = join(work, 'manifest.json');

if (!existsSync(helper)) {
  await buildPlayHelper(work);
}
if (!existsSync(manifest)) {
  makeFixtures(work);
}

const bundle = join(work, 'measure.mjs');
await build({ entryPoints: [fileURLToPath(new URL('./measure.mts', import.meta.url))], outfile: bundle, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent', external: ['vscode'] });
execFileSync('node', [bundle, manifest, helper, join(work, 'outcomes.json')], { stdio: 'inherit', env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' } });
if (!process.argv[2]) {
  rmSync(work, { recursive: true, force: true });
}
