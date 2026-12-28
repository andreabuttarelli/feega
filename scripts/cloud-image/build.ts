import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { promisify } from 'node:util';
import { main } from './cli';

const RUN_LIMIT_MS = 15 * 60_000;
const NPM_LIMIT_MS = 120_000;
const RUN_ID_BYTES = 4;

const exec = promisify(execFile);
const { AGENT37_API_KEY: _key, ...npmEnv } = process.env;

const code = await main(process.argv.slice(2), process.env, {
  http: async (url, init) => {
    const reply = await fetch(url, init);

    return { status: reply.status, json: () => reply.json() };
  },
  npm: async (args, cwd) => (await exec('npm', args, { cwd, env: npmEnv, timeout: NPM_LIMIT_MS })).stdout,
  nowMs: Date.now,
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  out: (line) => process.stdout.write(`${line}\n`),
  err: (line) => process.stderr.write(`${line}\n`),
  signals: process,
  limitMs: RUN_LIMIT_MS,
  runId: `${Date.now().toString(36)}${randomBytes(RUN_ID_BYTES).toString('hex')}`
});

process.exit(code);
