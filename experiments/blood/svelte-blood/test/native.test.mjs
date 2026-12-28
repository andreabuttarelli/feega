import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(import.meta.dirname, '../..');
const targets = path.join(root, 'svelte-blood/targets/desktop');
const workflow = path.join(root, '../../.github/workflows/blood-native.yml');
const scratch = (name) => fs.mkdtempSync(path.join(root, `.test-${name}-`));
const read = (...p) => fs.readFileSync(path.join(...p), 'utf8');

function linkBlock(source, platform) {
  const start = source.indexOf(`${platform}: Link`);
  assert.notEqual(start, -1, `${platform} Link missing`);
  let depth = 0, i = source.indexOf('{', start);
  for (; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}') { depth--; if (depth === 0) break; }
  }
  return source.slice(start, i + 1);
}

const listField = (block, field) => {
  const m = block.match(new RegExp(`\\b${field}\\s*:\\s*\\[([^\\]]*)\\]`));
  return m ? [...m[1].matchAll(/"([^"]*)"/g)].map((x) => x[1]) : [];
};

const pkg = read(targets, 'package.blood');
const symbols = [...read(targets, 'main.blood').matchAll(/=\s*"(feega_[a-z0-9_]+)"/g)].map((m) => m[1]);
const platforms = ['macos', 'linux', 'windows'];

test('native platform C sources do not mix C and C++ standard flags', () => {
  for (const platform of platforms) {
    const block = linkBlock(pkg, platform);
    const sources = listField(block, 'c_sources');
    const flags = listField(block, 'c_flags').filter((f) => /^-(std=)?(gnu)?\+\+/.test(f) || f === '-std=c++17');
    if (flags.length > 0) {
      const cSources = sources.filter((s) => s.endsWith('.c'));
      assert.deepEqual(cSources, [], `${platform} compiles C with ${flags.join(' ')}`);
    }
  }
});

test('every native platform defines every symbol the app calls', () => {
  for (const platform of platforms) {
    const block = linkBlock(pkg, platform);
    const text = listField(block, 'c_sources').map((s) => read(targets, s)).join('\n');
    for (const symbol of symbols) {
      const def = new RegExp(`\\b${symbol}\\s*\\([^;{}]*\\)\\s*\\{`, 'm');
      assert.match(text, def, `${platform} does not define ${symbol}`);
    }
  }
});

test('staging copies target vendor files for native includes', () => {
  const vendor = path.join(targets, 'vendor');
  const hadVendor = fs.existsSync(vendor);
  const dir = scratch('vendor');
  try {
    fs.mkdirSync(path.join(vendor, 'webview2/include'), { recursive: true });
    fs.writeFileSync(path.join(vendor, 'webview2/include/probe.h'), '#pragma once\n');
    fs.mkdirSync(path.join(dir, 'src'));
    const code = `import { sync } from ${JSON.stringify(new URL('../src/stage.mjs', import.meta.url).href)}; sync(${JSON.stringify(dir)}, ['desktop']);`;
    const run = spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: root, encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    assert.ok(fs.existsSync(path.join(dir, 'build/desktop/vendor/webview2/include/probe.h')));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    if (!hadVendor) fs.rmSync(vendor, { recursive: true, force: true });
    else fs.rmSync(path.join(vendor, 'webview2'), { recursive: true, force: true });
  }
});

test('a fresh desktop build locks packages and retries online', () => {
  const dir = scratch('lock');
  const bin = path.join(dir, 'bin');
  const log = path.join(dir, 'blood.log');
  try {
    fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
    fs.mkdirSync(bin, { recursive: true });
    const tool = path.join(bin, process.platform === 'win32' ? 'blood.cmd' : 'blood');
    const body = `#!/bin/sh\necho "$@" >> ${JSON.stringify(log)}\nif [ "$1" = pkg ] && [ "$2" = lock ]; then\n  case " $* " in *" --offline "*) exit 1 ;; esac\n  echo 'Lock {}' > package.lock\n  exit 0\nfi\nexit 0\n`;
    fs.writeFileSync(tool, body, { mode: 0o755 });
    const run = spawnSync(process.execPath, [path.join(root, 'svelte-blood/src/stage.mjs'), 'build', dir, 'desktop'], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
    });
    assert.equal(run.status, 0, `${run.stdout}${run.stderr}`);
    assert.ok(fs.existsSync(path.join(dir, 'build/desktop/package.lock')));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the Linux runner has the headers the native targets include', () => {
  const text = read(workflow);
  for (const dep of ['libgtk-3-dev', 'libwebkit2gtk-4.1-dev', 'libxext-dev', 'libxcb1-dev']) {
    assert.ok(text.includes(dep), `workflow misses ${dep}`);
  }
  assert.match(text, /WebView2/i, 'workflow never installs the WebView2 headers');
  assert.match(text, /vendor\/webview2\/include|webview2\/include/i);
});
