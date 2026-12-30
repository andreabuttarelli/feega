import { APP_DIR, MACHINE_MADE_FILE } from './bootstrap';
import { Clashed, type Clash } from './clash';

export const UPDATE_OLD_ARCHIVE = '/vercel/update-old.tgz';
export const UPDATE_NEW_ARCHIVE = '/vercel/update-new.tgz';
export const UPDATE_OLD_SHAS = '/vercel/update-old-shas.json';
export const UPDATE_FETCH_FAILED = 3;
export const UPDATE_DELTA_FILE = '/vercel/update-delta.json';

const UPDATE_DIR = '/vercel/update';
const REPORT_PREFIX = 'feega-update:';
const FOLDER = /^(\.|[A-Za-z0-9._@-]+(\/[A-Za-z0-9._@-]+)*)$/;

export type UpdateReport = { clashes: Clash[]; installDirs: string[]; written: string[]; removed: string[] };

type Fetching = { fetchOld: string; fetchNew: string };

const MERGE = String.raw`
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const [oldSource, newDir, app, madeFile] = process.argv.slice(1);
const MANIFESTS = new Set(["package.json", "package-lock.json", "npm-shrinkwrap.json", "pnpm-lock.yaml", "yarn.lock", "bun.lock", "bun.lockb"]);
const LOCKFILES = ["package-lock.json", "npm-shrinkwrap.json", "pnpm-lock.yaml", "yarn.lock", "bun.lock", "bun.lockb"];
const walk = (root) => {
  const found = new Map();
  const go = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) go(full);
      else if (entry.isFile()) found.set(path.relative(root, full), full);
    }
  };
  go(root);
  return found;
};
const read = (file) => {
  try {
    return fs.statSync(file).isFile() ? fs.readFileSync(file) : null;
  } catch {
    return null;
  }
};
const same = (a, b) => a !== null && b !== null && a.equals(b);
const blob = (bytes) => crypto.createHash("sha1").update("blob " + bytes.length + "\0").update(bytes).digest("hex");
const shasOf = (source) => source.endsWith(".json") ? new Map(Object.entries(JSON.parse(fs.readFileSync(source, "utf8")))) : new Map([...walk(source)].map(([rel, file]) => [rel, blob(read(file))]));
const before = shasOf(oldSource);
const after = walk(newDir);
const taken = new Set();
const copyName = (rel, bytes) => {
  const slash = rel.lastIndexOf("/") + 1;
  const dot = rel.lastIndexOf(".");
  const split = dot > slash ? dot : rel.length;
  for (let n = 1; ; n++) {
    const name = rel.slice(0, split) + (n === 1 ? ".from-github" : ".from-github-" + n) + rel.slice(split);
    if (taken.has(name) || after.has(name)) continue;
    const there = read(path.join(app, name));
    if (there === null || same(there, bytes)) {
      taken.add(name);
      return name;
    }
  }
};
const put = (rel, bytes, source) => {
  const target = path.join(app, rel);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, bytes, { mode: (fs.statSync(source).mode & 0o111) !== 0 ? 0o755 : 0o644 });
};
const clashes = [];
const written = [];
const removed = [];
const made = [];
const touched = new Set();
for (const rel of new Set([...before.keys(), ...after.keys()])) {
  const wasSha = before.get(rel) ?? null;
  const now = after.has(rel) ? read(after.get(rel)) : null;
  const nowSha = now === null ? null : blob(now);
  if (wasSha === nowSha) continue;
  touched.add(rel);
  const disk = read(path.join(app, rel));
  const diskSha = disk === null ? null : blob(disk);
  if (now === null) {
    if (disk === null) continue;
    if (diskSha === wasSha) {
      fs.rmSync(path.join(app, rel));
      removed.push(rel);
    } else {
      clashes.push({ path: rel, copy: null, what: "deleted-on-github" });
    }
    continue;
  }
  if (diskSha === nowSha) continue;
  if (disk === null || diskSha === wasSha) {
    put(rel, now, after.get(rel));
    written.push(rel);
    made.push(nowSha + " " + rel);
    if (disk === null && wasSha !== null) clashes.push({ path: rel, copy: null, what: "deleted-here" });
    continue;
  }
  const copy = copyName(rel, now);
  if (!same(read(path.join(app, copy)), now)) {
    put(copy, now, after.get(rel));
    written.push(copy);
  }
  made.push(nowSha + " " + copy);
  clashes.push({ path: rel, copy, what: "both-changed" });
}
if (made.length && fs.existsSync(madeFile)) fs.appendFileSync(madeFile, made.join("\n") + "\n");
const hasLock = (dir) => LOCKFILES.some((name) => fs.existsSync(path.join(app, dir, name)));
const installDirs = new Set();
for (const rel of touched) {
  if (!MANIFESTS.has(path.basename(rel))) continue;
  let dir = path.dirname(rel);
  const own = dir;
  while (!hasLock(dir) && dir !== ".") dir = path.dirname(dir);
  const target = hasLock(dir) ? dir : own;
  if (fs.existsSync(path.join(app, target, "node_modules"))) installDirs.add(target);
}
console.log("feega-update:" + JSON.stringify({ clashes, installDirs: [...installDirs], written, removed }));
`;

const UNPACK = String.raw`
const fs = require("fs"), path = require("path");
const [deltaFile, newDir, beforeFile] = process.argv.slice(1);
const delta = JSON.parse(fs.readFileSync(deltaFile, "utf8"));
for (const file of delta.files) {
  const target = path.join(newDir, file.path);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, Buffer.from(file.content, "base64"), { mode: file.exec ? 0o755 : 0o644 });
}
fs.writeFileSync(beforeFile, JSON.stringify(delta.before));
`;

export function deltaScript({ fetchDelta }: { fetchDelta: string }): string {
  return [
    `rm -rf ${UPDATE_DIR}`,
    `mkdir -p ${UPDATE_DIR}/new`,
    `if ! ( ${fetchDelta} ); then rm -rf ${UPDATE_DIR} ${UPDATE_DELTA_FILE}; exit ${UPDATE_FETCH_FAILED}; fi`,
    'set -e',
    `node -e '${UNPACK}' ${UPDATE_DELTA_FILE} ${UPDATE_DIR}/new ${UPDATE_DIR}/before.json`,
    `rm -f ${UPDATE_DELTA_FILE}`,
    `node -e '${MERGE}' ${UPDATE_DIR}/before.json ${UPDATE_DIR}/new ${APP_DIR} ${MACHINE_MADE_FILE}`,
    `rm -rf ${UPDATE_DIR}`
  ].join('\n');
}

export function treeUpdateScript({ fetchNew }: { fetchNew: string }): string {
  return [
    `rm -rf ${UPDATE_DIR}`,
    `mkdir -p ${UPDATE_DIR}/new`,
    `if ! ( ${fetchNew} ); then rm -rf ${UPDATE_DIR} ${UPDATE_NEW_ARCHIVE} ${UPDATE_OLD_SHAS}; exit ${UPDATE_FETCH_FAILED}; fi`,
    'set -e',
    `tar xzf ${UPDATE_NEW_ARCHIVE} --strip-components=1 -C ${UPDATE_DIR}/new`,
    `rm -f ${UPDATE_NEW_ARCHIVE}`,
    `node -e '${MERGE}' ${UPDATE_OLD_SHAS} ${UPDATE_DIR}/new ${APP_DIR} ${MACHINE_MADE_FILE}`,
    `rm -rf ${UPDATE_DIR} ${UPDATE_OLD_SHAS}`
  ].join('\n');
}

export function updateScript({ fetchOld, fetchNew }: Fetching): string {
  return [
    `rm -rf ${UPDATE_DIR}`,
    `mkdir -p ${UPDATE_DIR}/old ${UPDATE_DIR}/new`,
    `( ${fetchOld} ) & OLD_JOB=$!`,
    `( ${fetchNew} ) & NEW_JOB=$!`,
    'FAILED=',
    'wait $OLD_JOB || FAILED=1',
    'wait $NEW_JOB || FAILED=1',
    `if [ -n "$FAILED" ]; then rm -rf ${UPDATE_DIR} ${UPDATE_OLD_ARCHIVE} ${UPDATE_NEW_ARCHIVE}; exit ${UPDATE_FETCH_FAILED}; fi`,
    'set -e',
    `tar xzf ${UPDATE_OLD_ARCHIVE} --strip-components=1 -C ${UPDATE_DIR}/old`,
    `tar xzf ${UPDATE_NEW_ARCHIVE} --strip-components=1 -C ${UPDATE_DIR}/new`,
    `rm -f ${UPDATE_OLD_ARCHIVE} ${UPDATE_NEW_ARCHIVE}`,
    `node -e '${MERGE}' ${UPDATE_DIR}/old ${UPDATE_DIR}/new ${APP_DIR} ${MACHINE_MADE_FILE}`,
    `rm -rf ${UPDATE_DIR}`
  ].join('\n');
}

export function reportOf(stdout: string): UpdateReport | null {
  const line = stdout.split('\n').find((one) => one.startsWith(REPORT_PREFIX));
  if (!line) {
    return null;
  }

  try {
    return JSON.parse(line.slice(REPORT_PREFIX.length)) as UpdateReport;
  } catch {
    return null;
  }
}

export const behindClash = (): Clash => ({ path: '', copy: null, what: Clashed.Behind });

const NPM_INSTALL = 'npm install --no-audit --no-fund --loglevel=error';

function installIn(dir: string): string {
  if (!FOLDER.test(dir)) {
    throw new Error(`update: install folder is not plain: ${dir}`);
  }

  return [
    `cd ${APP_DIR}/${dir}`,
    'if [ -f pnpm-lock.yaml ]; then pnpm install --reporter=append-only',
    'elif [ -f yarn.lock ]; then yarn install --non-interactive --silent --ignore-engines',
    'elif [ -f bun.lock ] || [ -f bun.lockb ]; then bun install',
    `else ${NPM_INSTALL} || ${NPM_INSTALL} --legacy-peer-deps; fi`,
    '|| true'
  ].join('\n').replace('\n|| true', ' || true');
}

export const reinstallScript = (dirs: string[]): string => dirs.map((dir) => `( ${installIn(dir)} )`).join('\n');
