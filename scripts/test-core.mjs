import { execFileSync, spawnSync } from 'node:child_process';
import { isCore } from './core-tests.mjs';

const TEST_FILE = /\.test\.(ts|js)$/;
const DOM_TEST_FILE = /\.dom\.test\.ts$/;
const OUTSIDE = /^(landing|web-docs|web-blog|plugins|site-extension)\//;

const tracked = execFileSync('git', ['ls-files', '*.test.ts', '*.test.js'], { encoding: 'utf8', maxBuffer: 1 << 26 }).split('\n').filter(Boolean);
const files = tracked.filter((file) => TEST_FILE.test(file) && !OUTSIDE.test(file) && isCore(file));

const run = (args) => spawnSync('npx', ['vitest', 'run', ...args], { stdio: 'inherit' }).status ?? 1;

const node = run([...files.filter((file) => !DOM_TEST_FILE.test(file)), ...process.argv.slice(2)]);
const dom = files.some((file) => DOM_TEST_FILE.test(file)) ? run(['--config', 'vitest.dom.config.ts', ...files.filter((file) => DOM_TEST_FILE.test(file))]) : 0;

process.exit(node || dom);
