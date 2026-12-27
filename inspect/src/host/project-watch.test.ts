import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { watchProject, type Batch } from './project-watch';

const WATCH = fileURLToPath(new URL('./project-watch.ts', import.meta.url));
const IN_BUN = `const { watchProject } = await import(process.env.WATCH); watchProject(process.env.ROOT, (batch) => console.log(JSON.stringify(batch))); console.log('{}'); setInterval(() => undefined, 1000);`;
const READY_MS = 600;
const OLD_MS = 2500;
const hasBun = spawnSync('bun', ['--version']).status === 0;

const undo: (() => void)[] = [];

afterEach(() => undo.splice(0).forEach((step) => step()));

function inNode(root: string, heard: (batch: Partial<Batch>) => void) {
  undo.push(watchProject(root, heard).dispose);
}

function inBun(root: string, heard: (batch: Partial<Batch>) => void) {
  const host = spawn('bun', ['-e', IN_BUN], { env: { ...process.env, WATCH, ROOT: root }, stdio: ['ignore', 'pipe', 'inherit'] });
  undo.push(() => void host.kill());
  host.stdout.on('data', (lines) => String(lines).trim().split('\n').forEach((line) => heard(JSON.parse(line))));
}

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

describe.each([
  { host: 'Node', start: inNode, skip: false },
  { host: 'Bun', start: inBun, skip: !hasBun }
])('project files watched by $host', ({ start, skip }) => {
  it.skipIf(skip)('reports a file that a finished copy replaced, and not its old neighbours', async () => {
    const root = mkdtempSync(join(tmpdir(), 'feega-watch-'));
    undo.push(() => rmSync(root, { recursive: true, force: true }));
    mkdirSync(join(root, 'src'));
    writeFileSync(join(root, 'src/App.tsx'), 'old');
    writeFileSync(join(root, 'src/main.tsx'), 'old');
    await pause(OLD_MS);
    const heard: string[] = [];
    start(root, ({ content = [], structure = [] }) => heard.push(...content, ...structure));
    await pause(READY_MS);

    writeFileSync(join(root, 'src/.App.tsx.tmp'), 'new');
    renameSync(join(root, 'src/.App.tsx.tmp'), join(root, 'src/App.tsx'));

    await expect.poll(() => [...new Set(heard)], { timeout: 3000 }).toEqual(['src/App.tsx']);
  });
});
