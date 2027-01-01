import { AcpId, adapterOf } from '../../../../inspect/src/host/ai/acp-agents';
import { Manager, appOf as appFolderOf, lockfilesOf } from '../../../../packages/dev-run/src/run-plan';
import { APPS_LINE, appsOfLine, type AppChoice } from '../../../../packages/share-protocol/src/apps';
import { EDITOR_FIRST, OPENS_EARLY, OPENS_NO_FILES, SHARE_FAILED, SHARE_LIVE, SITE_SETTLED } from '../../../../packages/share-protocol/src/live';
import { CLOUD_SANDBOX_HOST, HOST_ENV } from '../../../../inspect/src/sources';
import { findPrunes } from '../../../../packages/carry-on/src/project-paths';
import { isOwnRepo } from './own-files';
import { LEGACY_PLACE, pathsOf, type Place, type ProjectPaths, makeRoot } from './places';

const LEGACY_PATHS = pathsOf(LEGACY_PLACE);

export enum Stage {
  Installing = 'installing',
  Starting = 'starting',
  Ready = 'ready',
  ReadyNoApp = 'ready-no-app',
  Failed = 'failed'
}

export const ADAPTER_DIR = '/vercel/feega-adapters';

export const CREDENTIAL_FILE = LEGACY_PATHS.credential;
export const CREDENTIAL_BODY_ENV = 'FEEGA_CREDENTIAL_BODY';

export function credentialWriteLines(place: Place = LEGACY_PLACE): string[] {
  const p = pathsOf(place);

  return [
    `if [ -n "\${${CREDENTIAL_BODY_ENV}:-}" ]; then`,
    `  (umask 077 && printf '%s' "$${CREDENTIAL_BODY_ENV}" > ${p.credential} && chmod 600 ${p.credential})`,
    'fi',
    `unset ${CREDENTIAL_BODY_ENV}`
  ];
}

export const STAGE_FILE = LEGACY_PATHS.stage;
export const BASELINE_FILE = LEGACY_PATHS.baseline;
export const MACHINE_MADE_FILE = LEGACY_PATHS.machineMade;
export const FILES_MARK_ENV = 'FEEGA_FILES_MARK';

export enum FilesWait {
  None = 'none',
  Mark = 'mark'
}
export const NOT_FETCHED = 'none';
export const PRIVATE_FILE = LEGACY_PATHS.private;
export const PRIVATE_LIST = LEGACY_PATHS.privateList;
export const CHATS_FILE = LEGACY_PATHS.chats;
const UNKNOWN_CHANGES = 1;
export const HOST_TARBALL = '/vercel/feega-host.tgz';

export const APP_DIR = LEGACY_PATHS.app;
const HOST_DIR = '/vercel/feegahost';
const HOST_MARK = `${HOST_DIR}/.package`;
const HOST_ENTRY = `${HOST_DIR}/node_modules/feega/cli.cjs`;
export const MARKS_FILE = LEGACY_PATHS.marks;
const USUAL_KEPT = 5;
const MARKS_ENV = 'FEEGA_MARKS_FILE';
const REJOIN_ENV = 'FEEGA_REJOIN_KEY_FILE';
export const REJOIN_FILE = LEGACY_PATHS.rejoin;
export const REJOIN_BODY_ENV = 'FEEGA_REJOIN_BODY';
export const REJOIN_TIMEOUT_SECONDS = 2;
const REJOIN_PATH = '/__feega/rejoin';
export const WAIT_ASSIGN_ENV = 'FEEGA_WAIT_ASSIGN';
export const ASSIGN_BODY_ENV = 'FEEGA_ASSIGN_BODY';
export const ASSIGN_TIMEOUT_SECONDS = 2;
const ASSIGN_PATH = '/__feega/assign';
const WAIT_PROBE_POLLS = 50;
const WAIT_PROBE_SLEEP_SECONDS = 0.2;
export const ENV_PRINT_ENV = 'FEEGA_ENV_PRINT';
export const ENV_PRINT_FILE = LEGACY_PATHS.envPrint;
export const SITE_LINE_FILE = LEGACY_PATHS.siteLine;
const markFn = (p: ProjectPaths): string => `mark() { echo "$1 $(( $(date +%s%N) / 1000000 ))" >> ${p.marks}; }`;

export enum OpenKind {
  First = 'first',
  Reopen = 'reopen'
}
const REPO_ARCHIVE = LEGACY_PATHS.repoArchive;
export const OLD_ARCHIVE = LEGACY_PATHS.oldArchive;
export const RESTORED_FILE = LEGACY_PATHS.restored;
export { SHARE_LIVE };
const NO_UPDATE_ENV = 'FEEGA_NO_UPDATE';
const APP_ENV = 'FEEGA_APP';
const APP_FILE_ENV = 'FEEGA_CHOICE_FILE';
const APP_HINT_ENV = 'FEEGA_APP_HINT';
export const ENV_EXAMPLES = ['.env.example', '.env.sample', '.env.template', '.env.dist'];
const MAX_ENV_REPORT_BYTES = 400;
const ENV_SEARCH_DEPTH = 5;
const STOP_WAIT_HALF_SECONDS = 20;
export const BROWSERS_DIR = '/vercel/browsers';
const BROWSERS_ENV = 'PLAYWRIGHT_BROWSERS_PATH';
const PLAYWRIGHT = 'playwright-core@1.65.2';
const BROWSER_PACKAGES = ['libglib2.0-0t64', 'libnspr4', 'libnss3', 'libatk1.0-0t64', 'libatk-bridge2.0-0t64', 'libdbus-1-3', 'libx11-6', 'libxcomposite1', 'libxdamage1', 'libxext6', 'libxfixes3', 'libxrandr2', 'libgbm1', 'libxcb1', 'libxkbcommon0', 'libasound2t64', 'libatspi2.0-0t64', 'fontconfig', 'fonts-liberation', 'fonts-noto-color-emoji'];
const NATIVE_BUILD_PACKAGES = ['python3', 'make', 'g++'];
const READY_POLL_SECONDS = 0.2;
const READY_WAIT_POLLS = 1500;
const LOCKFILE_NAMES = ['package-lock.json', 'npm-shrinkwrap.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lock', 'bun.lockb'];

const FAILED_PREFIX = `${Stage.Failed}:`;
const STAGE_BOOTSTRAP = 'bootstrap';
const LAST_LINE_CHARS = 300;
const NO_COLOR = "sed 's/\\x1b\\[[0-9;]*m//g'";

enum Step {
  Host = 'host',
  Tarball = 'tarball',
  Restore = 'restore',
  Start = 'start',
  Share = 'share'
}

const NOT_A_REASON = [EDITOR_FIRST, OPENS_EARLY, OPENS_NO_FILES, SITE_SETTLED, 'feega: editing', 'feega: starting its dev server', 'feega: editor ready', SHARE_LIVE, 'feega: Installing dependencies', 'feega: dependencies installed', 'feega: still installing', 'feega: preview of', APPS_LINE];

const REPO = /^[a-z0-9_.-]+\/[a-z0-9_.-]+$/;
const SHA = /^[0-9a-f]{6,64}$/;
const TICKET = /^[A-Za-z0-9_-]{20,128}$/;
const ARCHIVE_URL = /^https:\/\/[a-z0-9.-]+(:[0-9]+)?\/[A-Za-z0-9/_.-]*$/;
const HOST_PACKAGE = /^(feega@[0-9A-Za-z.-]+|\/vercel\/[A-Za-z0-9._-]+\.tgz)$/;

const PINNED_HOST = /^feega@[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$/;

const STAGES: readonly string[] = Object.values(Stage);

export type Archive = { url: string; ticket: string };

export type Restore = { link: string; kind?: CopyKind; old: { sha: string; archive: Archive | null } | null };

export type Bootstrap = { repo: string; sha: string; hostPackage: string; appDir?: string | null; appHint?: string | null; archive?: Archive | null; restore?: Restore | null; useSpare?: boolean };

export type Failure = { stage: string; reason: string };

export type AppStatus = { state: 'up' | 'down' | 'starting'; early?: boolean; reason: string | null; apps: AppChoice[]; env: string[]; named: string[]; output: string; answer: number | null };

export type HostShare = { sid: string; hostToken: string; url: string; expiresAt: string; project: string };

function plain(pattern: RegExp, value: string, what: string): string {
  if (!pattern.test(value)) {
    throw new Error(`bootstrap: ${what} is not plain: ${value}`);
  }

  return value;
}

export function hostInstall(pack: string): string {
  return `if [ "$(cat ${HOST_MARK} 2>/dev/null)" != "${pack}" ]; then npm install --prefix ${HOST_DIR} --no-audit --no-fund --loglevel=error ${pack} && echo "${pack}" > ${HOST_MARK}; fi`;
}

export function adapterInstall(): string {
  const { pkg, version, overrides } = adapterOf(AcpId.Feega)!;
  const folder = `${ADAPTER_DIR}/${pkg.replace('/', '__')}@${version}${Object.values(overrides ?? {}).map((pin) => `+${pin}`).join('')}`;
  const manifest = JSON.stringify({ name: 'feega-adapter', private: true, dependencies: { [pkg]: version }, overrides });

  return [`mkdir -p ${folder}`, `echo '${manifest}' > ${folder}/package.json`, `npm install --prefix ${folder} --no-audit --no-fund --loglevel=error`, `echo full > ${folder}/.feega-ready`].join('\n');
}

export function browserInstall(): string {
  return [
    `PLAYWRIGHT_BROWSERS_PATH=${BROWSERS_DIR} npx --yes ${PLAYWRIGHT} install chromium-headless-shell`,
    `rm -rf ${BROWSERS_DIR}/ffmpeg-*`,
    'sudo -n apt-get update -qq',
    `sudo -n env DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends ${[...BROWSER_PACKAGES, ...NATIVE_BUILD_PACKAGES].join(' ')}`,
    'sudo -n apt-get clean',
    'sudo -n rm -rf /var/lib/apt/lists/*'
  ].join('\n');
}

const OPENCODE_VERSION = '1.19.6';

export const opencodeInstall = (): string => `npm i -g opencode-ai@${OPENCODE_VERSION}`;

export const opencodeCheck = (): string => `[ "$(opencode --version)" = "${OPENCODE_VERSION}" ]`;

export const opencodeEnsure = (): string => `${opencodeCheck()} || ${opencodeInstall()}`;

export function baseSetupScript(hostPackage: string): string {
  const pack = plain(PINNED_HOST, hostPackage, 'host package');

  return ['set -e', `mkdir -p ${HOST_DIR}`, hostInstall(pack), 'npm i -g bun', opencodeInstall(), 'corepack enable', adapterInstall(), browserInstall()].join('\n');
}

const ROOT_CHOICE = '.';

export function chosenAppOf(raw: string): string | null {
  return raw.trim() === ROOT_CHOICE ? '' : appFolderOf(raw);
}

export function appHintOf(projectName: string): string | null {
  return appFolderOf(projectName.trim().toLowerCase().replace(/\s+/g, '-'));
}

function remembered(hint: string | null, p: ProjectPaths): string {
  const named = hint ? ` elif [ -f ${hint}/package.json ]; then export ${APP_ENV}=${hint};` : '';

  return `if [ -s ${p.appFile} ]; then export ${APP_ENV}="$(cat ${p.appFile})";${named} fi`;
}

function appExport(appDir: string | null, hint: string | null, p: ProjectPaths): string[] {
  if (appDir === null) {
    return [remembered(hint, p)];
  }
  if (appDir === '') {
    return [`: > ${p.appFile}`, `unset ${APP_ENV}`];
  }
  const folder = appFolderOf(appDir);
  if (!folder || folder !== appDir) {
    throw new Error(`bootstrap: app folder is not plain: ${appDir}`);
  }

  return [`echo ${folder} > ${p.appFile}`, `export ${APP_ENV}=${folder}`];
}

const APP_SET = 'set:';

export const appFileProbe = (place: Place = LEGACY_PLACE): string => {
  const p = pathsOf(place);

  return `if [ -f ${p.appFile} ]; then echo "${APP_SET}$(cat ${p.appFile})"; fi`;
};

export const appFileSays = (output: string, appDir: string): boolean => output.trim() === `${APP_SET}${appDir}`;

export function hostScript(appDir: string | null = null, hint: string | null = null, wait: FilesWait = FilesWait.None, place: Place = LEGACY_PLACE): string {
  const p = pathsOf(place);
  const dir = wait === FilesWait.Mark ? HOST_DIR : p.app;
  const mark = wait === FilesWait.Mark ? [`export ${FILES_MARK_ENV}=${p.files}`, ...(hint ? [`export ${APP_HINT_ENV}=${hint}`] : [])] : [];

  return [
    `if [ -f ${p.pid} ] && kill -0 "$(cat ${p.pid})" 2>/dev/null; then exit 0; fi`,
    `cd ${dir}`,
    `export ${NO_UPDATE_ENV}=1`,
    `export ${BROWSERS_ENV}=${BROWSERS_DIR}`,
    `export ${MARKS_ENV}=${p.marks}`,
    `export ${REJOIN_ENV}=${p.rejoin}`,
    `export ${APP_FILE_ENV}=${p.appFile}`,
    ...mark,
    ...appExport(appDir, hint, p),
    `echo "$${ENV_PRINT_ENV}" > ${p.envPrint}`,
    `nohup node ${HOST_ENTRY} ${p.app} --no-open --port ${place.port} > ${p.log} 2>&1 &`,
    `echo $! > ${p.pid}`
  ].join('\n');
}

export const lastRunWipe = (place: Place = LEGACY_PLACE): string => {
  const p = pathsOf(place);

  return `rm -f ${p.stage} ${p.log} ${p.pid}`;
};

export const sleptRunWipe = (place: Place = LEGACY_PLACE): string => {
  const p = pathsOf(place);

  return [
    `line=$(${NO_COLOR} ${p.log} 2>/dev/null | grep -E '${APP_STARTED}' | tail -n 1)`,
    `if [ -n "$line" ]; then printf '%s\\n' "$line" > ${p.siteLine}; else rm -f ${p.siteLine}; fi`,
    `rm -f ${p.stage} ${p.log}`
  ].join('\n');
};

export function rejoinScript(place: Place = LEGACY_PLACE): string {
  const p = pathsOf(place);

  return [
    markFn(p),
    `[ -s ${p.rejoin} ] || exit 11`,
    `[ -f ${p.pid} ] && kill -0 "$(cat ${p.pid})" 2>/dev/null || exit 12`,
    `[ "$(cat ${p.envPrint} 2>/dev/null)" = "$${ENV_PRINT_ENV}" ] || exit 13`,
    `port=$(grep -o 'app on http://[^ ]*' ${p.siteLine} 2>/dev/null | grep -oE '[0-9]+/?$' | tr -d / | head -n 1)`,
    `if [ -n "$port" ]; then curl -s -m ${REJOIN_TIMEOUT_SECONDS} -o /dev/null "http://127.0.0.1:$port/" || exit 15; fi`,
    `code=$(curl -s -m ${REJOIN_TIMEOUT_SECONDS} -o /dev/null -w '%{http_code}' -X POST -H "Authorization: Bearer $(cat ${p.rejoin})" --data "$${REJOIN_BODY_ENV}" http://127.0.0.1:${place.port}${REJOIN_PATH})`,
    '[ "$code" = 200 ] || exit 14',
    `{ [ -s ${p.siteLine} ] && cat ${p.siteLine}; echo '${SHARE_LIVE}'; } >> ${p.log}`,
    `rm -f ${p.marks}`,
    'mark begin',
    `mark ${OpenKind.Reopen}`,
    'mark host',
    'mark site'
  ].join('\n');
}

export function hostRestart(appDir: string | null, hint: string | null = null, place: Place = LEGACY_PLACE): string {
  const p = pathsOf(place);

  return [
    markFn(p),
    `rm -f ${p.log} ${p.marks}`,
    'mark begin',
    `mark ${OpenKind.Reopen}`,
    `if [ -f ${p.pid} ]; then`,
    `  kill "$(cat ${p.pid})" 2>/dev/null || true`,
    `  for i in $(seq 1 ${STOP_WAIT_HALF_SECONDS}); do kill -0 "$(cat ${p.pid})" 2>/dev/null || break; sleep 0.5; done`,
    `  kill -9 "$(cat ${p.pid})" 2>/dev/null || true`,
    '  true',
    'fi',
    `rm -f ${p.pid}`,
    hostScript(appDir, hint, FilesWait.None, place),
    `( trap '' HUP; ${usualScript(OpenKind.Reopen, place)} ) > /dev/null 2>&1 &`
  ].join('\n');
}

export function seedEnv(place: Place = LEGACY_PLACE): string {
  const p = pathsOf(place);
  const names = ENV_EXAMPLES.map((name) => `-name '${name}'`).join(' -o ');
  const empty = "grep -E \"^[A-Za-z_][A-Za-z0-9_]*=(\\\"\\\"|'')?[[:space:]]*(#.*)?\\$\" \"$dir/.env\" | cut -d= -f1 >> " + p.envReport + ' || true';

  return [
    `: > ${p.envReport}`,
    `find . -maxdepth ${ENV_SEARCH_DEPTH} -type f \\( ${names} \\) -not -path '*/node_modules/*' -not -path './.git/*' | while read -r file; do`,
    '  dir=$(dirname "$file")',
    '  if [ ! -e "$dir/.env" ] && [ ! -e "$dir/.env.local" ]; then',
    '    cp "$file" "$dir/.env"',
    `    ${empty}`,
    '  fi',
    'done',
    `sort -u ${p.envReport} -o ${p.envReport}`
  ].join('\n');
}

export function bunInstall(): string {
  const lockfiles = lockfilesOf(Manager.Bun).map((file) => `[ -f ${file} ]`).join(' || ');

  return `command -v bun > /dev/null || if ${lockfiles} || grep -q '"packageManager"[[:space:]]*:[[:space:]]*"bun' package.json 2>/dev/null; then npm i -g bun; fi`;
}

export function fetchLine(repo: string, sha: string, archive: Archive | null, file: string = REPO_ARCHIVE): string {
  if (isOwnRepo(repo)) {
    throw new Error(`bootstrap: cannot fetch own project: ${repo}`);
  }

  if (!archive) {
    return `curl -fsSL -o ${file} https://api.github.com/repos/${repo}/tarball/${sha}`;
  }

  const url = plain(ARCHIVE_URL, archive.url, 'archive url');
  const ticket = plain(TICKET, archive.ticket, 'archive ticket');

  return `curl -fsSL -H "Authorization: Bearer ${ticket}" -o ${file} "${url}?repo=${repo}&sha=${sha}"`;
}

export function deltaFetchLine({ repo, from, to, ticket, url, file }: { repo: string; from: string; to: string; ticket: string; url: string; file: string }): string {
  const target = plain(ARCHIVE_URL, url, 'delta url');
  const bearer = plain(TICKET, ticket, 'delta ticket');

  return `curl -fsSL -H "Authorization: Bearer ${bearer}" -o ${file} "${target}?repo=${repo}&from=${from}&to=${to}"`;
}

const CHATS_KEY = 'feegaInspect.aiChats';
const STATE_ROOT = 'path.join(process.env.XDG_CACHE_HOME || path.join(process.env.FEEGA_HOME || require("os").homedir(), ".cache"), "feega")';
const HOME_ROOT = 'path.join(process.env.FEEGA_HOME || require("os").homedir(), ".feega")';

export const COLLECT_CHATS = String.raw`
const fs = require("fs"), path = require("path");
const root = ${STATE_ROOT};
const home = ${HOME_ROOT};
const names = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir) : []);
const carried = (dir, base = dir, out = {}) => {
  for (const name of names(dir)) {
    const at = path.join(dir, name);
    const kind = fs.lstatSync(at);
    if (kind.isDirectory()) carried(at, base, out);
    else if (kind.isFile()) out[path.relative(base, at).split(path.sep).join("/")] = fs.readFileSync(at).toString("base64");
  }
  return out;
};
const out = {};
for (const key of names(root)) {
  const file = path.join(root, key, "state.json");
  if (!fs.existsSync(file)) continue;
  const chats = JSON.parse(fs.readFileSync(file, "utf8"))["${CHATS_KEY}"];
  if (!Array.isArray(chats) || chats.length === 0) continue;
  const pictures = path.join(root, key, "chat-images");
  out[key] = { chats, images: Object.fromEntries(names(pictures).map((name) => [name, fs.readFileSync(path.join(pictures, name)).toString("base64")])), attachments: carried(path.join(home, "attachments", key)), artifacts: carried(path.join(home, "artifacts", key)) };
}
const text = Object.keys(out).length === 0 ? "" : JSON.stringify(out);
fs.rmSync(process.argv[1], { force: true });
if (text) fs.writeFileSync(process.argv[1], text);
console.log(Buffer.byteLength(text));
`;

const MERGE_CHATS = String.raw`
const fs = require("fs"), path = require("path");
const [carried, app] = process.argv.slice(1);
const root = ${STATE_ROOT};
const home = ${HOME_ROOT};
const put = (kind, key, entries) => {
  const folder = path.join(home, kind, key);
  for (const [name, base64] of Object.entries(entries || {})) {
    const at = path.resolve(folder, name);
    if (!at.startsWith(path.resolve(folder) + path.sep)) continue;
    fs.mkdirSync(path.dirname(at), { recursive: true });
    fs.writeFileSync(at, Buffer.from(base64, "base64"));
  }
};
for (const [key, { chats, images, attachments, artifacts }] of Object.entries(JSON.parse(fs.readFileSync(carried, "utf8")))) {
  if (path.basename(key) !== key) continue;
  const dir = path.join(root, key), file = path.join(dir, "state.json");
  const state = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  const have = state["${CHATS_KEY}"] || [];
  const known = new Set(have.map((chat) => chat.id));
  const added = chats.filter((chat) => !known.has(chat.id)).map(({ cwd, ...chat }) => (cwd && fs.existsSync(cwd) ? { ...chat, cwd } : chat));
  fs.mkdirSync(path.join(dir, "chat-images"), { recursive: true });
  for (const [name, base64] of Object.entries(images)) fs.writeFileSync(path.join(dir, "chat-images", path.basename(name)), Buffer.from(base64, "base64"));
  put("attachments", key, attachments);
  put("artifacts", key, artifacts);
  fs.writeFileSync(file, JSON.stringify({ ...state, ["${CHATS_KEY}"]: [...have, ...added] }, null, 2));
}
`;

const KEPT_NAME = 'case "${f##*/}" in ?*.*) kept="${f%.*}.from-github.${f##*.}";; *) kept="$f.from-github";; esac';

const unpackFiles = (p: ProjectPaths): string[] => {
  const staging = `${p.private}.d`;

  return [
    `if [ -f ${p.private} ]; then`,
    `  rm -rf ${staging}; mkdir -p ${staging}`,
    `  tar xzf ${p.private} -C ${staging} || true`,
    `  ( cd ${staging} && find . -type f | sed 's|^\\./||' ) | while IFS= read -r f; do`,
    `    cur="${p.app}/$f"`,
    `    if [ -f "$cur" ] && ! cmp -s "${staging}/$f" "$cur"; then ${KEPT_NAME}; mv "$cur" "${p.app}/$kept"; fi`,
    `    mkdir -p "$(dirname "$cur")" && cp -p "${staging}/$f" "$cur"`,
    '  done',
    `  rm -rf ${staging}`,
    'fi'
  ];
};

const mergeChats = (p: ProjectPaths): string => `if [ -f ${p.chats} ]; then node -e '${MERGE_CHATS}' ${p.chats} ${p.app} || true; fi`;

export const unpackPrivate = (place: Place = LEGACY_PLACE): string => {
  const p = pathsOf(place);

  return [...unpackFiles(p), mergeChats(p)].join('\n');
};

export function dropLoopLinks(dir: string): string {
  const own = 'case "$(cd "$(dirname "$link")" && pwd -P)/" in "$(readlink -f "$link")"/*) rm -f "$link";; esac';

  return `find ${dir} -type l -not -path '*/node_modules/*' -not -path '*/.git/*' | while read -r link; do ${own}; done`;
}

const COPY_LINK = /^(https:\/\/|file:\/\/)[A-Za-z0-9._~:/?#@!$&()*+,=%-]+$/;

export enum CopyKind {
  Tree = 'tree',
  Delta = 'delta'
}

const APPLY_DELTA = String.raw`
const fs = require("fs"), zlib = require("zlib"), path = require("path");
const [copyFile, app, old, list] = process.argv.slice(1);
const copy = JSON.parse(zlib.gunzipSync(fs.readFileSync(copyFile)).toString());
const read = (p) => (fs.existsSync(p) ? fs.readFileSync(p) : null);
const same = (a, b) => a !== null && b !== null && a.equals(b);
const kept = (f) => {
  const m = f.match(/^(.*)\.([^./]+)$/);
  return m && m[1] !== "" && !m[1].endsWith("/") ? m[1] + ".from-github." + m[2] : f + ".from-github";
};
const done = [];
for (const f of copy.files) {
  const cur = path.join(app, f.path);
  const now = read(cur);
  const next = Buffer.from(f.base64, "base64");
  if (same(now, next)) continue;
  if (now !== null && !same(now, read(path.join(old, f.path)))) fs.renameSync(cur, path.join(app, kept(f.path)));
  fs.mkdirSync(path.dirname(cur), { recursive: true });
  fs.writeFileSync(cur, next, { mode: f.mode === "100755" ? 0o755 : 0o644 });
  done.push(f.path);
}
for (const p of copy.deleted) {
  const cur = path.join(app, p);
  if (!same(read(cur), read(path.join(old, p)))) continue;
  fs.rmSync(cur);
  done.push(p);
}
fs.writeFileSync(list, done.join("\n") + "\n");
`;

type Restoring = { url: string; old: string; p: ProjectPaths };

const RESTORE_BODY: Record<CopyKind, ({ url, old, p }: Restoring) => string[]> = {
  [CopyKind.Tree]: ({ url, old, p }) => {
    const clash = 'case "${f##*/}" in ?*.*) kept="${f%.*}.from-github.${f##*.}";; *) kept="$f.from-github";; esac';

    return [
      `curl -fsSL "${url}" | tar xzf - -C ${p.restoreDir}/new`,
      `: > ${p.restored}`,
      `( cd ${p.restoreDir}/new && find . -type f | sed 's|^\./||' ) | while IFS= read -r f; do`,
      `  new="${p.restoreDir}/new/$f"; cur="${p.app}/$f"; old="${old}/$f"`,
      '  if [ -f "$old" ] && cmp -s "$new" "$old"; then continue; fi',
      '  if [ -f "$cur" ] && cmp -s "$new" "$cur"; then continue; fi',
      '  if [ -f "$cur" ] && { [ ! -f "$old" ] || ! cmp -s "$cur" "$old"; }; then',
      `    ${clash}`,
      `    mv "$cur" "${p.app}/$kept"`,
      '  fi',
      '  mkdir -p "$(dirname "$cur")"',
      '  cp "$new" "$cur"',
      `  echo "$f" >> ${p.restored}`,
      'done'
    ];
  },
  [CopyKind.Delta]: ({ url, old, p }) => [`curl -fsSL "${url}" -o ${p.restoreDir}/copy.json.gz`, `node -e '${APPLY_DELTA}' ${p.restoreDir}/copy.json.gz ${p.app} ${old} ${p.restored}`]
};

export function restoreScript(link: string, fetchOld: string | null, kind: CopyKind = CopyKind.Tree, place: Place = LEGACY_PLACE): string {
  const p = pathsOf(place);
  const url = plain(COPY_LINK, link, 'copy link');
  const old = fetchOld ? `${p.restoreDir}/old` : p.app;

  return [
    `rm -rf ${p.restoreDir}`,
    `mkdir -p ${p.restoreDir}/new ${p.restoreDir}/old`,
    ...(fetchOld ? [fetchOld, `tar xzf ${p.oldArchive} --strip-components=1 -C ${p.restoreDir}/old`, `rm -f ${p.oldArchive}`] : []),
    ...RESTORE_BODY[kind]({ url, old, p }),
    `rm -rf ${p.restoreDir}`
  ].join('\n');
}

function restoreOf(repo: string, restore: Restore | null | undefined, place: Place): string[] {
  if (!restore) {
    return [];
  }

  const p = pathsOf(place);
  const fetchOld = !isOwnRepo(repo) && restore.old ? fetchLine(repo, plain(SHA, restore.old.sha, 'old sha'), restore.old.archive, p.oldArchive) : null;

  return [`step ${Step.Restore}`, restoreScript(restore.link, fetchOld, restore.kind, place)];
}

export function waitingHostScript(hostPackage: string, place: Place = LEGACY_PLACE): string {
  const p = pathsOf(place);
  const pack = plain(HOST_PACKAGE, hostPackage, 'host package');

  return [
    'set -e',
    `mkdir -p ${p.app} ${HOST_DIR}`,
    hostInstall(pack),
    `if [ -f ${p.pid} ] && kill -0 "$(cat ${p.pid})" 2>/dev/null; then exit 0; fi`,
    `cd ${HOST_DIR}`,
    `export ${NO_UPDATE_ENV}=1`,
    `export ${BROWSERS_ENV}=${BROWSERS_DIR}`,
    `export ${MARKS_ENV}=${p.marks}`,
    `export ${REJOIN_ENV}=${p.rejoin}`,
    `export ${APP_FILE_ENV}=${p.appFile}`,
    `export ${FILES_MARK_ENV}=${p.files}`,
    `export ${WAIT_ASSIGN_ENV}=1`,
    `nohup node ${HOST_ENTRY} ${p.app} --no-open --port ${place.port} > ${p.log} 2>&1 &`,
    `echo $! > ${p.pid}`
  ].join('\n');
}

export function waitingProbeScript(place: Place = LEGACY_PLACE): string {
  const p = pathsOf(place);

  return [
    `for i in $(seq 1 ${WAIT_PROBE_POLLS}); do`,
    `  [ -f ${p.pid} ] && kill -0 "$(cat ${p.pid})" 2>/dev/null || exit 1`,
    `  if [ -s ${p.rejoin} ] && curl -s -m ${ASSIGN_TIMEOUT_SECONDS} -o /dev/null http://127.0.0.1:${place.port}/; then exit 0; fi`,
    `  sleep ${WAIT_PROBE_SLEEP_SECONDS}`,
    'done',
    'exit 1'
  ].join('\n');
}

function stopWaitingLines(p: ProjectPaths): string[] {
  return [
    `if [ -f ${p.pid} ]; then`,
    `  kill "$(cat ${p.pid})" 2>/dev/null || true`,
    `  for i in $(seq 1 ${STOP_WAIT_HALF_SECONDS}); do kill -0 "$(cat ${p.pid})" 2>/dev/null || break; sleep 0.5; done`,
    `  kill -9 "$(cat ${p.pid})" 2>/dev/null || true`,
    'fi',
    `rm -f ${p.pid}`
  ];
}

export function assignOrFallbackScript(pack: string, appDir: string | null = null, hint: string | null = null, place: Place = LEGACY_PLACE): string {
  const p = pathsOf(place);
  const checkedPack = plain(HOST_PACKAGE, pack, 'host package');
  const sendAssign = [
    `[ "$(cat ${HOST_MARK} 2>/dev/null)" = "${checkedPack}" ]`,
    `[ -s ${p.rejoin} ]`,
    `[ -f ${p.pid} ] && kill -0 "$(cat ${p.pid})" 2>/dev/null`,
    `code=$(printf '%s' "$${ASSIGN_BODY_ENV}" | curl -s -m ${ASSIGN_TIMEOUT_SECONDS} -o /dev/null -w '%{http_code}' -X POST -H "Authorization: Bearer $(cat ${p.rejoin})" -H 'Content-Type: application/json' --data-binary @- http://127.0.0.1:${place.port}${ASSIGN_PATH})`,
    '[ "$code" = 200 ]'
  ].join(' && ');

  return [
    ...appExport(appDir, hint, p),
    `echo "$${ENV_PRINT_ENV}" > ${p.envPrint}`,
    `SENT=1; { ${sendAssign}; } || SENT=0`,
    `unset ${ASSIGN_BODY_ENV}`,
    'if [ "$SENT" = 0 ]; then',
    ...stopWaitingLines(p).map((line) => `  ${line}`),
    `  ${hostInstall(checkedPack)}`,
    `  ${hostScript(appDir, hint, FilesWait.Mark, place)}`,
    'fi'
  ].join('\n');
}

function repoLines(name: string, commit: string, archive: Archive | null, place: Place): string[] {
  const p = pathsOf(place);
  if (isOwnRepo(name)) {
    return [`cd ${p.app}`, unpackPrivate(place), dropLoopLinks(p.app), seedEnv(place), 'git init -q'];
  }

  return [
    `step ${Step.Tarball}`,
    `cd ${p.app}`,
    fetchLine(name, commit, archive, p.repoArchive),
    `tar xzf ${p.repoArchive} --strip-components=1`,
    `rm -f ${p.repoArchive}`,
    unpackPrivate(place),
    dropLoopLinks(p.app),
    seedEnv(place),
    'git init -q',
    `git remote add origin https://github.com/${name}.git`
  ];
}

export const dropPrivate = (place: Place = LEGACY_PLACE): string => {
  const p = pathsOf(place);

  return `rm -f ${p.private} ${p.chats}`;
};

export function bootstrapScript({ repo, sha, hostPackage, appDir = null, appHint = null, archive = null, restore = null, useSpare = false }: Bootstrap, place: Place = LEGACY_PLACE): string {
  const p = pathsOf(place);
  const name = plain(REPO, repo, 'repo');
  const commit = plain(SHA, sha, 'sha');
  const pack = plain(HOST_PACKAGE, hostPackage, 'host package');
  const hostJob = useSpare ? assignOrFallbackScript(pack, appDir, appHint, place) : `${hostInstall(pack)}; ${hostScript(appDir, appHint, FilesWait.Mark, place)}`;

  return [
    'set -e',
    ...makeRoot(place),
    ...credentialWriteLines(place),
    `exec >> ${p.bootLog} 2>&1`,
    `last_error() { grep -v '^[[:space:]]*$' ${p.bootLog} | tail -n 1 | tr -d '\\r' | cut -c1-${LAST_LINE_CHARS}; }`,
    `host_line() { { grep -h 'feega:' ${p.log} || tail -n 3 ${p.log}; } 2>/dev/null | ${NO_COLOR} | tail -n 1 | tr -d '\\r' | cut -c1-${LAST_LINE_CHARS}; }`,
    'step() { STEP=$1; echo "boot: $1"; }',
    `stop_host() { if [ -n "\${HOST_JOB:-}" ]; then kill $HOST_JOB 2>/dev/null || true; wait $HOST_JOB 2>/dev/null || true; fi; if [ -f ${p.pid} ]; then kill "$(cat ${p.pid})" 2>/dev/null || true; fi; }`,
    `opened() { grep -q '${SHARE_LIVE}' ${p.log} && { ! grep -q '${OPENS_NO_FILES}' ${p.log} || grep -q '${EDITOR_FIRST}' ${p.log}; }; }`,
    markFn(p),
    `rm -f ${p.marks}`,
    'mark begin',
    `mark ${OpenKind.First}`,
    `trap 'WHY=$(last_error); stop_host; echo "${FAILED_PREFIX}$STEP:$WHY" > ${p.stage}' ERR`,
    `echo ${Stage.Installing} > ${p.stage}`,
    `mkdir -p ${p.app} ${HOST_DIR}`,
    `( set -e; ${hostJob} ) &`,
    'HOST_JOB=$!',
    ...(useSpare ? [`unset ${ASSIGN_BODY_ENV}`] : []),
    ...repoLines(name, commit, archive, place),
    `step ${Step.Host}`,
    'wait $HOST_JOB',
    'corepack enable',
    bunInstall(),
    `touch ${p.baseline}`,
    ...restoreOf(name, restore, place),
    `touch ${p.files}`,
    dropPrivate(place),
    `echo ${Stage.Starting} > ${p.stage}`,
    `step ${Step.Start}`,
    `( ${hostScript(appDir, appHint, FilesWait.None, place)} )`,
    `for i in $(seq 1 ${READY_WAIT_POLLS}); do opened && break; kill -0 "$(cat ${p.pid})" 2>/dev/null || break; sleep ${READY_POLL_SECONDS}; done`,
    `if ! opened; then if kill -0 "$(cat ${p.pid})" 2>/dev/null; then WHY=${Step.Share}; else WHY=${Step.Start}; fi; LINE=$(host_line); stop_host; echo "${FAILED_PREFIX}$WHY:$LINE" > ${p.stage}; exit 1; fi`,
    `( ${machineMadeScript(place)} )`,
    `${readyStage(place)} > ${p.stage}`,
    `( trap '' HUP; ${lockfilesMadeScript(place)} ) > /dev/null 2>&1 &`,
    `( trap '' HUP; ${usualScript(OpenKind.First, place)} ) > /dev/null 2>&1 &`
  ].join('\n');
}

const APP_PROBE = 'app_state';
const DOWN_PREFIX = 'down:';
const APPS_PREFIX = 'apps:';
const ENV_PREFIX = 'env:';
const NAMED_PREFIX = 'named:';
const OUTPUT_PREFIX = 'output:';
const ANSWER_PREFIX = 'answer:';
const OUTPUT_LINE_BREAK = '|';
const ANSWER_TIMEOUT_S = 3;
const OUTPUT_CHARS = 300;
const MISSING_WORDS = 'undefined|not configured|not set|missing|required|non configurata';
const STARTING = 'starting';
const EARLY = 'early';
const APP_STARTED = 'feega: started the dev server|feega: attached to a dev server';
const NO_APP_REASON = 'The app did not start';
const NOT_ANSWERING = 'The app is not answering';

export function appProbe(place: Place = LEGACY_PLACE): string {
  const p = pathsOf(place);
  const skipped = NOT_A_REASON.map((line) => `-e '${line}'`).join(' ');
  const sayEarly = `if ! [ -f ${p.pid} ] || kill -0 "$(cat ${p.pid})" 2>/dev/null; then echo ${EARLY}; fi`;

  return [
    `${APP_PROBE}() {`,
    `  if ! grep -q '${SHARE_LIVE}' ${p.log} 2>/dev/null; then echo ${STARTING}; return; fi`,
    `  if grep -q '${OPENS_NO_FILES}' ${p.log} 2>/dev/null && ! grep -q '${SITE_SETTLED}' ${p.log} 2>/dev/null; then echo ${STARTING}; ${sayEarly}; return; fi`,
    `  if grep -q '${EDITOR_FIRST}' ${p.log} 2>/dev/null && ! grep -q '${SITE_SETTLED}' ${p.log} 2>/dev/null; then echo ${STARTING}; if grep -q '${OPENS_EARLY}' ${p.log}; then ${sayEarly}; fi; return; fi`,
    `  local names=$(head -c ${MAX_ENV_REPORT_BYTES} ${p.envReport} 2>/dev/null)`,
    `  local named=$(echo "$names" | while read -r n; do [ -n "$n" ] && grep -q -F "$n" ${p.log} && echo "$n"; done | tr '\\n' ',' | sed 's/,$//')`,
    `  local others=$(echo "$names" | while read -r n; do [ -n "$n" ] && ! grep -q -F "$n" ${p.log} && echo "$n"; done | tr '\\n' ',' | sed 's/,$//')`,
    `  local env=$(echo "$named,$others" | sed 's/^,//; s/,$//; s/,,/,/')`,
    `  local out=$(${NO_COLOR} ${p.log} 2>/dev/null | grep -iE '${MISSING_WORDS}' | tail -n 3 | tr '\\n' '${OUTPUT_LINE_BREAK}' | tr -d '\\r' | cut -c1-${OUTPUT_CHARS})`,
    `  local line=$(${NO_COLOR} ${p.log} 2>/dev/null | grep -E '${APP_STARTED}' | tail -n 1)`,
    '  if [ -n "$line" ]; then',
    "    local port=$(echo \"$line\" | grep -o 'app on http://[^ ]*' | grep -oE '[0-9]+/?$' | tr -d / | head -n 1)",
    '    if [ -n "$port" ] && ! (exec 3<>/dev/tcp/127.0.0.1/$port) 2>/dev/null; then',
    `      echo "${DOWN_PREFIX}${NOT_ANSWERING}"; return`,
    '    fi',
    '    echo up',
    `    if [ -n "$env" ]; then echo "${ENV_PREFIX}$env"; fi`,
    `    if [ -n "$named" ]; then echo "${NAMED_PREFIX}$named"; fi`,
    `    if [ -n "$out" ]; then echo "${OUTPUT_PREFIX}$out"; fi`,
    `    echo "${ANSWER_PREFIX}$(curl -s -o /dev/null -w '%{http_code}' --max-time ${ANSWER_TIMEOUT_S} http://127.0.0.1:$port/ 2>/dev/null)"`,
    '    return',
    '  fi',
    `  local why=$(${NO_COLOR} ${p.log} 2>/dev/null | grep '^feega:' | grep -v -F ${skipped} | tail -n 1 | tr -d '\\r' | cut -c1-${LAST_LINE_CHARS})`,
    `  local apps=$(${NO_COLOR} ${p.log} 2>/dev/null | grep -F '${APPS_LINE}' | tail -n 1 | sed 's/^${APPS_LINE} *//' | tr -d '\\r')`,
    `  echo "${DOWN_PREFIX}\${why:-${NO_APP_REASON}}"`,
    `  if [ -n "$apps" ]; then echo "${APPS_PREFIX}$apps"; fi`,
    `  if [ -n "$env" ]; then echo "${ENV_PREFIX}$env"; fi`,
    `  if [ -n "$named" ]; then echo "${NAMED_PREFIX}$named"; fi`,
    `  if [ -n "$out" ]; then echo "${OUTPUT_PREFIX}$out"; fi`,
    '}',
    APP_PROBE
  ].join('\n');
}

function readyStage(place: Place = LEGACY_PLACE): string {
  return `if [ "$(${appProbe(place)} | head -n 1)" = up ]; then echo ${Stage.Ready}; else echo ${Stage.ReadyNoApp}; fi`;
}

export function stageProbe(place: Place = LEGACY_PLACE): string {
  const p = pathsOf(place);

  return [`stage=$(cat ${p.stage} 2>/dev/null)`, `case "$stage" in ${Stage.Ready}|${Stage.ReadyNoApp}) ${readyStage(place)};; *) echo "$stage";; esac`].join('\n');
}

export function appOf(output: string): AppStatus | null {
  const [first, ...rest] = output.trim().split('\n');
  const valueOf = (prefix: string) => rest.find((line) => line.startsWith(prefix))?.slice(prefix.length) ?? '';
  const listOf = (prefix: string) => valueOf(prefix).split(',').filter(Boolean);
  const answerOf = () => Number(valueOf(ANSWER_PREFIX)) || null;
  const keys = () => ({ env: listOf(ENV_PREFIX), named: listOf(NAMED_PREFIX), output: valueOf(OUTPUT_PREFIX), answer: answerOf() });

  if (first === 'up') {
    return { state: first, reason: null, apps: [], ...keys() };
  }
  if (first === STARTING) {
    return { state: first, ...(rest.includes(EARLY) && { early: true }), reason: null, apps: [], env: [], named: [], output: '', answer: null };
  }
  if (!first.startsWith(DOWN_PREFIX)) {
    return null;
  }

  return { state: 'down', reason: first.slice(DOWN_PREFIX.length) || null, apps: appsOfLine(`${APPS_LINE} ${valueOf(APPS_PREFIX)}`), ...keys() };
}

const BUSY_WINDOW_MINUTES = 2;

export const busyProbe = (place: Place = LEGACY_PLACE): string => {
  const p = pathsOf(place);
  const paths = [p.app, HOST_DIR, p.bootLog, p.log, p.stage];

  return `boot_silence() { if [ -n "$(find ${paths.join(' ')} -mmin -${BUSY_WINDOW_MINUTES} -print -quit 2>/dev/null)" ]; then echo busy; else echo silent; fi; }; boot_silence`;
};

export const filesGuard = (place: Place = LEGACY_PLACE): string => {
  const p = pathsOf(place);

  return `{ [ -f ${p.files} ] || [ -f ${p.machineMade} ] || grep -q '^boot: ${Step.Start}$' ${p.bootLog} 2>/dev/null || { grep -q '${SHARE_LIVE}' ${p.log} 2>/dev/null && ! grep -q '${OPENS_NO_FILES}' ${p.log} 2>/dev/null; }; }`;
};

export const filesProbe = (place: Place = LEGACY_PLACE): string => `${filesGuard(place)} || echo ${NOT_FETCHED}`;

export const holdsWorkProbe = (place: Place = LEGACY_PLACE): string => `git -C ${pathsOf(place).app} rev-parse --is-inside-work-tree`;

export function changesProbe(place: Place = LEGACY_PLACE): string {
  const p = pathsOf(place);
  const pruned = findPrunes(p.app);

  return [
    `${filesGuard(place)} || { echo 0; exit 0; }`,
    `[ -f ${p.baseline} ] || { echo ${UNKNOWN_CHANGES}; exit 0; }`,
    `cd ${p.app}`,
    `find ${p.app} \\( ${pruned} \\) -prune -o -type f -newer ${p.baseline} -print | while read -r file; do`,
    `  grep -qxF "$(git hash-object "$file") \${file#${p.app}/}" ${p.machineMade} 2>/dev/null || echo changed`,
    'done | wc -l'
  ].join('\n');
}

export function machineMadeScript(place: Place = LEGACY_PLACE): string {
  const p = pathsOf(place);
  const pruned = findPrunes(p.app);

  return [
    `[ -f ${p.machineMade} ] && exit 0`,
    `[ -f ${p.baseline} ] || exit 0`,
    `cd ${p.app}`,
    `find ${p.app} \\( ${pruned} \\) -prune -o -type f -newer ${p.baseline} -print | while read -r file; do`,
    `  rel="\${file#${p.app}/}"`,
    `  grep -qxF "$rel" ${p.restored} 2>/dev/null || echo "$(git hash-object "$file") $rel"`,
    `done > ${p.machineMade}`
  ].join('\n');
}

const OPEN_FACTS = String.raw`
const fs = require("fs");
const [marksFile, usualFile, kind, mode] = process.argv.slice(1);
const text = (file) => { try { return fs.readFileSync(file, "utf8"); } catch { return ""; } };
const marks = {};
let seen = false;
for (const line of text(marksFile).split("\n")) {
  const [name, at] = line.split(" ");
  if (name === "begin") { for (const key of Object.keys(marks)) delete marks[key]; marks.begin = Number(at); continue; }
  if (name && Number(at) > 0) marks[name] = Number(at);
}
if (mode === "record") {
  const { begin, host, install, installed, site } = marks;
  if (!begin || !host || !site) process.exit(0);
  const open = { files: host - begin, starting: site - (installed ?? host) };
  if (install && installed) open.installing = installed - install;
  const lines = text(usualFile).split("\n").filter(Boolean);
  lines.push(JSON.stringify(open));
  fs.writeFileSync(usualFile, lines.slice(-USUAL_KEPT).join("\n") + "\n");
}
`;

export function recordScript(kind: OpenKind, place: Place = LEGACY_PLACE): string {
  const p = pathsOf(place);
  const script = OPEN_FACTS.replace('USUAL_KEPT', String(USUAL_KEPT));

  return `node -e '${script}' ${p.marks} ${p.usual}-${kind} ${kind} record`;
}

export function usualScript(kind: OpenKind, place: Place = LEGACY_PLACE): string {
  const p = pathsOf(place);

  return [
    `for i in $(seq 1 ${READY_WAIT_POLLS}); do grep -q '${SITE_SETTLED}' ${p.log} 2>/dev/null && break; sleep ${READY_POLL_SECONDS}; done`,
    `grep -q '${SITE_SETTLED}' ${p.log} 2>/dev/null || exit 0`,
    'sleep 0.2',
    recordScript(kind, place)
  ].join('\n');
}

export function openingProbe(place: Place = LEGACY_PLACE): string {
  const p = pathsOf(place);

  return [
    `if grep -q '^${OpenKind.First} ' ${p.marks} 2>/dev/null; then KIND=${OpenKind.First}; else KIND=${OpenKind.Reopen}; fi`,
    `if grep -q 'feega: editing' ${p.log} 2>/dev/null; then echo host=1; else echo host=0; fi`,
    `if grep -q 'feega: dependencies installed' ${p.log} 2>/dev/null; then echo install=done; elif grep -q 'Installing dependencies' ${p.log} 2>/dev/null; then echo install=active; else echo install=none; fi`,
    `if grep -q '${SITE_SETTLED}' ${p.log} 2>/dev/null; then echo site=1; else echo site=0; fi`,
    `grep -E '^(begin|first|reopen|host|install|installed|site) ' ${p.marks} 2>/dev/null | sed 's/^/mark /'`,
    `tail -n ${USUAL_KEPT} ${p.usual}-$KIND 2>/dev/null | sed 's/^/usual /'`,
    'true'
  ].join('\n');
}

export function lockfilesMadeScript(place: Place = LEGACY_PLACE): string {
  const p = pathsOf(place);
  const pruned = findPrunes(p.app);
  const names = LOCKFILE_NAMES.map((name) => `-name '${name}'`).join(' -o ');

  return [
    `grep -q '${EDITOR_FIRST}' ${p.log} 2>/dev/null || exit 0`,
    `for i in $(seq 1 ${READY_WAIT_POLLS}); do grep -q '${SITE_SETTLED}' ${p.log} && break; sleep ${READY_POLL_SECONDS}; done`,
    `cd ${p.app}`,
    `find ${p.app} \\( ${pruned} \\) -prune -o -type f \\( ${names} \\) -newer ${p.baseline} -print | while read -r file; do`,
    `  echo "$(git hash-object "$file") \${file#${p.app}/}" >> ${p.machineMade}`,
    'done'
  ].join('\n');
}

export function wakeProbe(place: Place = LEGACY_PLACE): string {
  const p = pathsOf(place);
  const failed = `${FAILED_PREFIX}${Step.Share}:`;

  return [
    `if grep -q '${SHARE_LIVE}' ${p.log} && kill -0 "$(cat ${p.pid} 2>/dev/null)" 2>/dev/null; then ${readyStage(place)}`,
    `elif grep -q '${SHARE_FAILED}' ${p.log}; then echo "${failed}$(grep -h '${SHARE_FAILED}' ${p.log} | ${NO_COLOR} | tail -n 1 | tr -d '\\r' | cut -c1-${LAST_LINE_CHARS})"`,
    `else echo ${Stage.Starting}; fi`
  ].join('\n');
}

export const REBUILD_MARK = LEGACY_PATHS.rebuildMark;

export const rebuildMarkProbe = (place: Place = LEGACY_PLACE): string => `cat ${pathsOf(place).rebuildMark} 2>/dev/null || true`;

export const clearRebuildMark = (place: Place = LEGACY_PLACE): string => `rm -f ${pathsOf(place).rebuildMark}`;

export const HOST_FILE_MISSING = 42;

const IMAGE_FILE = /^\/vercel\/.+\.tgz$/;
const PLAIN_VERSION = /^\d+\.\d+\.\d+$/;
const PACK_TIMEOUT_SECONDS = 20;
const PACK_TMP_TEMPLATE = '/vercel/.feega-pack-XXXXXX';

export function hostUpgradeScript(hostPackage: string): string {
  const pack = plain(HOST_PACKAGE, hostPackage, 'host package');
  const present = IMAGE_FILE.test(pack) ? [`[ -f ${pack} ] || exit ${HOST_FILE_MISSING}`] : [];

  return ['set -e', ...present, `mkdir -p ${HOST_DIR}`, hostInstall(pack)].join('\n');
}

export enum ReopenHost {
  Ok = 'ok',
  Missing = 'missing',
  Failed = 'failed'
}

export type ReopenQuick = { filesOk: boolean; host: ReopenHost };

export const REOPEN_FILES_PREFIX = 'feega-reopen-files:';
export const REOPEN_HOST_PREFIX = 'feega-reopen-host:';
const REOPEN_FILES_OK = 'ok';

export function reopenQuickScript({ slept, hostPackage }: { slept: boolean; hostPackage: string | null }, place: Place = LEGACY_PLACE): string {
  const wipe = slept ? sleptRunWipe(place) : lastRunWipe(place);
  const upgrade = hostPackage === null
    ? [`echo ${REOPEN_HOST_PREFIX}${ReopenHost.Ok}`]
    : [
        '(',
        hostUpgradeScript(hostPackage),
        ') >/dev/null 2>&1',
        'host_code=$?',
        `if [ "$host_code" = 0 ]; then`,
        `  echo ${REOPEN_HOST_PREFIX}${ReopenHost.Ok}`,
        `elif [ "$host_code" = ${HOST_FILE_MISSING} ]; then`,
        `  echo ${REOPEN_HOST_PREFIX}${ReopenHost.Missing}`,
        'else',
        `  echo ${REOPEN_HOST_PREFIX}${ReopenHost.Failed}`,
        'fi'
      ];

  return [
    `${filesGuard(place)} || { echo ${REOPEN_FILES_PREFIX}${NOT_FETCHED}; exit 0; }`,
    `echo ${REOPEN_FILES_PREFIX}${REOPEN_FILES_OK}`,
    wipe,
    ...upgrade,
    `( trap '' HUP; ${opencodeEnsure()} ) >/dev/null 2>&1 &`
  ].join('\n');
}

export function parseReopenQuick(stdout: string): ReopenQuick {
  const lines = stdout.split('\n').map((line) => line.trim());
  const files = lines.find((line) => line.startsWith(REOPEN_FILES_PREFIX))?.slice(REOPEN_FILES_PREFIX.length);
  const host = lines.find((line) => line.startsWith(REOPEN_HOST_PREFIX))?.slice(REOPEN_HOST_PREFIX.length);
  const parsedHost = host === ReopenHost.Ok || host === ReopenHost.Missing ? host : ReopenHost.Failed;

  return { filesOk: files !== NOT_FETCHED, host: parsedHost };
}

export function hostFetchScript(target: string, version: string): string {
  const pack = plain(HOST_PACKAGE, target, 'host package');
  if (!IMAGE_FILE.test(pack)) {
    throw new Error(`bootstrap: host tarball is not plain: ${target}`);
  }
  const ver = plain(PLAIN_VERSION, version, 'host version');

  return [
    'set -e',
    `tmp=$(mktemp -d ${PACK_TMP_TEMPLATE})`,
    'trap \'rm -rf "$tmp"\' EXIT',
    `timeout ${PACK_TIMEOUT_SECONDS} npm pack feega@${ver} --pack-destination "$tmp" >/dev/null`,
    `mv "$tmp/feega-${ver}.tgz" ${pack}`,
    `mkdir -p ${HOST_DIR}`,
    `${hostInstall(pack)} || { rm -f ${pack}; exit 1; }`
  ].join('\n');
}

export function hostEnv({ sid, hostToken, url, expiresAt, project }: HostShare, place: Place = LEGACY_PLACE): Record<string, string> {
  return { FEEGA_SHARE_SID: sid, FEEGA_SHARE_HOST_TOKEN: hostToken, FEEGA_SHARE_URL: url, FEEGA_SHARE_EXPIRES_AT: expiresAt, FEEGA_CLOUD_PROJECT: project, FEEGA_MACHINE_CREDENTIAL: pathsOf(place).credential, FEEGA_ADAPTER_DIR: ADAPTER_DIR, [HOST_ENV]: CLOUD_SANDBOX_HOST };
}

export function failureOf(output: string): Failure | null {
  const text = output.trim();
  if (text === Stage.Failed) {
    return { stage: STAGE_BOOTSTRAP, reason: '' };
  }

  return text.startsWith(FAILED_PREFIX) ? parseFailure(text.slice(FAILED_PREFIX.length)) : null;
}

export function parseFailure(stored: string): Failure {
  const at = stored.indexOf(':');

  return at < 0 ? { stage: stored, reason: '' } : { stage: stored.slice(0, at), reason: stored.slice(at + 1) };
}

const STORED_CHARS = 60;
const OWN_NAME = /^feega: /;

export function storeFailure({ stage, reason }: Failure): string {
  const whole = reason ? `${stage}:${reason}` : stage;

  return whole.length <= STORED_CHARS ? whole : `${stage}:${reason.replace(OWN_NAME, '')}`.slice(0, STORED_CHARS);
}

export function stageOf(output: string): Stage | null {
  const text = output.trim();
  if (failureOf(text)) {
    return Stage.Failed;
  }

  return STAGES.includes(text) ? (text as Stage) : null;
}
