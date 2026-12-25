import { build } from 'esbuild';
import { chromium } from 'playwright';
import { mkdtempSync, writeFileSync, readFileSync, statSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const RUNS = Number(process.env.RUNS ?? 15);
const ONLY = process.env.PAIRS?.split(',');
const HEAP_PAIRS = (process.env.HEAP_PAIRS ?? 'small text change').split(',');
const out = mkdtempSync(join(tmpdir(), 'pixel-diff-bench-'));

const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const fixed = (value) => value.toFixed(1);

const common = { bundle: true, format: 'iife', target: 'es2022', logLevel: 'error' };
await build({ ...common, entryPoints: [join(here, '../../src/webview/pixel-diff.worker.ts')], outfile: join(out, 'worker.js') });
await build({ ...common, minify: true, entryPoints: [join(here, '../../src/webview/pixel-diff.worker.ts')], outfile: join(out, 'worker.min.js') });
await build({ ...common, entryPoints: [join(here, 'reference-worker.ts')], outfile: join(out, 'reference-worker.js') });
await build({ ...common, entryPoints: [join(here, 'words-worker.ts')], outfile: join(out, 'words-worker.js') });
const wasmDir = process.env.WASM_DIR ?? join(here, 'rust/target/wasm');
const WASM_KEYS = ['rust', 'rust-safe', 'rust-simd', 'rust-simd-safe', 'blood-scalar', 'blood-simd'];
const wasmFiles = Object.fromEntries(WASM_KEYS.filter((key) => existsSync(join(wasmDir, `${key}.wasm`))).map((key) => [key, `${key}.wasm`]));
const wasmWorkers = {};
const sizes = {};
for (const [key, file] of Object.entries(wasmFiles)) {
  const wasm = readFileSync(join(wasmDir, file));
  const base64 = wasm.toString('base64');
  await build({ ...common, entryPoints: [join(here, 'wasm-worker.ts')], outfile: join(out, `${key}-worker.js`), define: { WASM_BASE64: JSON.stringify(base64) } });
  await build({ ...common, minify: true, entryPoints: [join(here, 'wasm-worker.ts')], outfile: join(out, `${key}-worker.min.js`), define: { WASM_BASE64: JSON.stringify('') } });
  wasmWorkers[key] = readFileSync(join(out, `${key}-worker.js`), 'utf8');
  sizes[key] = { wasmBytes: wasm.length, wasmGzipBytes: gzipSync(wasm).length, glueMinifiedBytes: statSync(join(out, `${key}-worker.min.js`)).size, workerWithBase64Bytes: Buffer.byteLength(wasmWorkers[key]) };
}
await build({
  ...common,
  entryPoints: [join(here, 'page.ts')],
  outfile: join(out, 'page.js'),
  define: {
    WORKER_SOURCE: JSON.stringify(readFileSync(join(out, 'worker.js'), 'utf8')),
    WORDS_WORKER_SOURCE: JSON.stringify(readFileSync(join(out, 'words-worker.js'), 'utf8')),
    REFERENCE_WORKER_SOURCE: JSON.stringify(readFileSync(join(out, 'reference-worker.js'), 'utf8')),
    WASM_WORKER_SOURCES: JSON.stringify(wasmWorkers)
  }
});
writeFileSync(join(out, 'index.html'), '<!doctype html><meta charset="utf-8"><script src="page.js"></script>');

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage();
await page.goto(`file://${join(out, 'index.html')}`);
await page.evaluate(() => window.bench.setup());
const { implementations, pairs } = await page.evaluate(() => ({ implementations: window.bench.implementations, pairs: window.bench.pairs }));
const client = await page.context().newCDPSession(page);

const heapOf = async (implementation, pair) => {
  await client.send('HeapProfiler.enable');
  await client.send('HeapProfiler.collectGarbage');
  await client.send('HeapProfiler.startSampling', { samplingInterval: 256, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
  await page.evaluate(([i, p]) => window.bench.once(i, p), [implementation, pair]);
  const { profile } = await client.send('HeapProfiler.stopSampling');
  const sum = (node) => node.selfSize + node.children.reduce((total, child) => total + sum(child), 0);

  return sum(profile.head);
};

const FIRST_CALL_PAIR = process.env.FIRST_PAIR ?? 'small text change';
const firstCalls = {};
const firstIndex = pairs.findIndex((each) => each.name === FIRST_CALL_PAIR);
for (let implementation = 0; implementation < implementations.length; implementation++) {
  const ms = [];
  for (let run = 0; run < RUNS; run++) {
    await page.evaluate((i) => window.bench.fresh(i), implementation);
    const result = await page.evaluate((p) => window.bench.first(p), firstIndex);
    ms.push(result.ms);
    if (!result.exact) {
      process.stderr.write(`first call differs: ${implementations[implementation]}\n`);
    }
  }
  firstCalls[implementations[implementation]] = { pair: FIRST_CALL_PAIR, medianMs: fixed(median(ms)), minMs: fixed(Math.min(...ms)), maxMs: fixed(Math.max(...ms)) };
}

const rows = [];
const wanted = pairs.map((each, index) => ({ ...each, index })).filter((each) => !ONLY || ONLY.includes(each.name));
for (const pair of wanted) {
  const samples = implementations.map(() => ({ ms: [], blocked: [], exact: true, copyIn: [], compute: [], copyOut: [] }));
  for (let run = 0; run < RUNS; run++) {
    for (let implementation = 0; implementation < implementations.length; implementation++) {
      const result = await page.evaluate(([i, p]) => window.bench.once(i, p), [implementation, pair.index]);
      samples[implementation].ms.push(result.ms);
      samples[implementation].blocked.push(result.blocked);
      samples[implementation].exact &&= result.exact;
      if (result.timing) {
        samples[implementation].copyIn.push(result.timing.copyIn);
        samples[implementation].compute.push(result.timing.compute);
        samples[implementation].copyOut.push(result.timing.copyOut);
      }
    }
  }
  process.stderr.write(`${pair.name} timed\n`);
  const heaps = [];
  for (let implementation = 0; implementation < implementations.length; implementation++) {
    heaps.push(HEAP_PAIRS.includes(pair.name) ? await heapOf(implementation, pair.index) : null);
  }
  implementations.forEach((name, implementation) => {
    const { ms, blocked, exact, copyIn, compute, copyOut } = samples[implementation];
    rows.push({ pair: pair.name, pixels: pair.pixels, implementation: name, medianMs: fixed(median(ms)), minMs: fixed(Math.min(...ms)), maxMs: fixed(Math.max(...ms)), medianLongestBlockMs: fixed(median(blocked)), worstBlockMs: fixed(Math.max(...blocked)), mainHeapMB: heaps[implementation] == null ? null : fixed(heaps[implementation] / 1e6), sameAsRecorded: exact, ...(copyIn.length ? { medianCopyInMs: fixed(median(copyIn)), medianComputeMs: fixed(median(compute)), medianCopyOutMs: fixed(median(copyOut)) } : {}) });
  });
}

const size = (file) => statSync(join(out, file)).size;
const report = { runs: RUNS, firstCalls, wasmSizes: sizes, chrome: browser.version(), loadBefore: process.env.LOAD, rows, workerMinifiedBytes: size('worker.min.js'), workerBase64Bytes: Math.ceil((size('worker.min.js') * 4) / 3) };
console.log(JSON.stringify(report, null, 1));
await browser.close();
