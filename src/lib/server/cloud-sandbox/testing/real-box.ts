import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { APP_DIR } from '../bootstrap';
import type { Run } from '../collect';

const MACHINE_ROOT = '/vercel';
const SHARED_TMP = '/tmp/feega-';
const BASELINE_FILE = '.feega-baseline';
const FILES_FILE = '.feega-files';
const MAC_STAT = 'stat() { command stat -f %z "$3"; }\nbase64() { if [ -n "$2" ]; then command base64 -i "$2"; else command base64; fi | tr -d "\\n"; }';
const MINUTE_MS = 60_000;
const MAX_OUTPUT_BYTES = 100_000_000;
const START_MS = Date.UTC(2026, 0, 1);

export type RealBox = {
  app: string;
  run: Run;
  write: (path: string, text: string) => void;
  remove: (path: string) => void;
  markBaseline: () => void;
  discard: () => void;
};

export enum Fetched {
  Whole = 'whole',
  Nothing = 'nothing'
}

let clockMs = START_MS;

export function realBox(fetched = Fetched.Whole): RealBox {
  const dir = mkdtempSync(join(tmpdir(), 'feega-real-box-'));
  const app = join(dir, APP_DIR.slice(MACHINE_ROOT.length + 1));
  const touch = (path: string) => {
    clockMs += MINUTE_MS;
    utimesSync(path, new Date(clockMs), new Date(clockMs));
  };

  mkdirSync(app, { recursive: true });
  if (fetched === Fetched.Whole) {
    execFileSync('git', ['init', '-q'], { cwd: app });
    writeFileSync(join(dir, FILES_FILE), '');
  }

  return {
    app,
    run: async (script) => execFileSync('bash', ['-c', `${MAC_STAT}\n${script.replaceAll(MACHINE_ROOT, dir).replaceAll(SHARED_TMP, `${dir}/feega-`)}`], { encoding: 'utf8', maxBuffer: MAX_OUTPUT_BYTES, env: { ...process.env, HOME: dir, XDG_CACHE_HOME: '', FEEGA_HOME: '' } }),
    write: (path, text) => {
      mkdirSync(dirname(join(app, path)), { recursive: true });
      writeFileSync(join(app, path), text);
      touch(join(app, path));
    },
    remove: (path) => rmSync(join(app, path), { recursive: true, force: true }),
    markBaseline: () => {
      writeFileSync(join(dir, BASELINE_FILE), '');
      touch(join(dir, BASELINE_FILE));
    },
    discard: () => rmSync(dir, { recursive: true, force: true })
  };
}
