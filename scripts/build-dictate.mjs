import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const APP = 'Feega Dictation.app';
const EXECUTABLE = 'dictate';
const MIN_MACOS = '13.0';
const ARCHS = { arm64: 'arm64', x64: 'x86_64' };
const AD_HOC = '-';
const DICTATION_DIR = fileURLToPath(new URL('../inspect/src/host/dictation/', import.meta.url));
const SOURCES = "export { PLIST } from './dictation-macos';\nexport { DICTATE_SOURCE } from './dictate-source';";
export const DEFAULT_OUT = fileURLToPath(new URL('../native/dictation', import.meta.url));

export function planOf({ source, work, app, identity = AD_HOC }) {
  const macos = join(app, 'Contents', 'MacOS');
  const slices = Object.entries(ARCHS).map(([name, arch]) => ({ name, file: join(work, `${EXECUTABLE}-${name}`), arch }));
  const compiles = slices.map(({ file, arch }) => ['swiftc', '-O', '-target', `${arch}-apple-macos${MIN_MACOS}`, source, '-o', file]);
  const sign = identity === AD_HOC ? ['codesign', '--force', '-s', AD_HOC, app] : ['codesign', '--force', '--timestamp', '--options', 'runtime', '-s', identity, app];

  return [...compiles, ['lipo', '-create', ...slices.map(({ file }) => file), '-output', join(macos, EXECUTABLE)], sign];
}

export function hashOf(parts) {
  const hash = createHash('sha256');
  for (const key of Object.keys(parts).sort()) {
    const value = Buffer.from(parts[key]);
    hash.update(`${key}:${value.length}:`).update(value);
  }

  return hash.digest('hex');
}

export async function inputsHash() {
  const work = await mkdtemp(join(tmpdir(), 'feega-dictate-hash-'));
  try {
    const { plist, swift } = await sourcesOf(work);
    const plan = JSON.stringify(planOf({ source: 'SOURCE', work: 'WORK', app: 'APP' }));
    const script = await readFile(fileURLToPath(import.meta.url), 'utf8');

    return hashOf({ script, plist, swift, plan });
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

async function sourcesOf(work) {
  const bundle = join(work, 'sources.mjs');
  await build({ stdin: { contents: SOURCES, resolveDir: DICTATION_DIR, loader: 'ts' }, outfile: bundle, bundle: true, platform: 'node', format: 'esm', target: 'node20', logLevel: 'silent' });
  const { PLIST, DICTATE_SOURCE } = await import(pathToFileURL(bundle).href);

  return { plist: PLIST, swift: DICTATE_SOURCE };
}

export async function buildDictate(out = DEFAULT_OUT) {
  const work = await mkdtemp(join(tmpdir(), 'feega-dictate-'));
  const app = join(out, APP);
  try {
    const { plist, swift } = await sourcesOf(work);
    const source = join(work, 'dictate.swift');
    await rm(app, { recursive: true, force: true });
    await mkdir(join(app, 'Contents', 'MacOS'), { recursive: true });
    await writeFile(source, swift);
    await writeFile(join(app, 'Contents', 'Info.plist'), plist);
    for (const [command, ...args] of planOf({ source, work, app, identity: process.env.DICTATE_SIGN_IDENTITY })) {
      execFileSync(command, args, { stdio: 'inherit' });
    }
    await chmod(join(app, 'Contents', 'MacOS', EXECUTABLE), 0o755);
  } finally {
    await rm(work, { recursive: true, force: true });
  }

  return app;
}

const [, entry, out] = process.argv;

if (entry === fileURLToPath(import.meta.url)) {
  console.log(await buildDictate(out));
}
