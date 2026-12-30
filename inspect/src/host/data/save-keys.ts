import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { lstat, mkdir, readFile, realpath, rename, unlink, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, resolve, sep } from 'node:path';
import { promisify } from 'node:util';
import { CLOUD_SANDBOX_HOST, HOST_ENV } from '../../sources';
import { NAMES_ENV } from '../redact';
import { withEnv, type EnvVar } from './env-text';

const execFileAsync = promisify(execFile);

const MAX_VARS = 100;
const MAX_VALUE_CHARS = 8192;
const NAME_PATTERN = /^[A-Z_][A-Z0-9_]*$/;
const RESERVED_PREFIX = 'FEEGA_';
const RESERVED_NAMES: ReadonlySet<string> = new Set([
  'PATH',
  'HOME',
  'SHELL',
  'USER',
  'PWD',
  'NODE_OPTIONS',
  'NODE_PATH',
  'LD_PRELOAD',
  'LD_LIBRARY_PATH',
  'DYLD_INSERT_LIBRARIES'
]);
const FILE_MODE = 0o600;
const ENV_LOCAL = '.env.local';
const ENV_DEFAULT = '.env';
const LINE_BREAK = /[\r\n]/;

export type SaveKeysResult = { saved: true } | { saved: false; reason: string };

export type SaveKeysApi = (vars: EnvVar[]) => Promise<void>;

export type SaveKeysInput = {
  root: string;
  vars: readonly EnvVar[];
  host?: Record<string, string | undefined>;
  saveCloud?: SaveKeysApi;
};

type GitResult = { ok: boolean; out: string };

async function runGit(cwd: string, args: string[]): Promise<GitResult> {
  try {
    const { stdout } = await execFileAsync('git', args, { cwd });
    return { ok: true, out: stdout.trim() };
  } catch {
    return { ok: false, out: '' };
  }
}

function validateVars(vars: readonly EnvVar[]): string | null {
  if (!Array.isArray(vars) || vars.length === 0) {
    return 'No keys were given.';
  }
  if (vars.length > MAX_VARS) {
    return `Too many keys (maximum ${MAX_VARS}).`;
  }

  const seen = new Set<string>();
  for (const entry of vars) {
    if (!entry || typeof entry.key !== 'string' || typeof entry.value !== 'string') {
      return 'Invalid key entry.';
    }
    if (!NAME_PATTERN.test(entry.key)) {
      return `Invalid key name: ${entry.key}.`;
    }
    if (entry.key.startsWith(RESERVED_PREFIX) || RESERVED_NAMES.has(entry.key)) {
      return `Reserved key name: ${entry.key}.`;
    }
    if (seen.has(entry.key)) {
      return `Duplicate key name: ${entry.key}.`;
    }
    if (entry.value.includes('\0')) {
      return `Invalid value for ${entry.key}.`;
    }
    if (LINE_BREAK.test(entry.value)) {
      return `Value for ${entry.key} cannot contain a line break.`;
    }
    if (entry.value.length > MAX_VALUE_CHARS) {
      return `Value for ${entry.key} is too long.`;
    }
    seen.add(entry.key);
  }

  return null;
}

async function existsLstat(path: string): Promise<boolean> {
  try {
    await lstat(path);
    return true;
  } catch {
    return false;
  }
}

async function isInsideRoot(root: string, target: string): Promise<boolean> {
  try {
    const realRoot = await realpath(root);
    const stat = await lstat(target);
    if (!stat.isSymbolicLink()) {
      return true;
    }

    const realTarget = await realpath(target);
    return realTarget === realRoot || realTarget.startsWith(realRoot + sep);
  } catch {
    return false;
  }
}

async function ensureExcluded(root: string, fileName: string): Promise<string | null> {
  const inRepo = await runGit(root, ['rev-parse', '--is-inside-work-tree']);
  if (!inRepo.ok) {
    return null;
  }

  const tracked = await runGit(root, ['ls-files', '--error-unmatch', fileName]);
  if (tracked.ok) {
    return `${fileName} is tracked by git. Refusing to write keys into a tracked file.`;
  }

  const ignored = await runGit(root, ['check-ignore', '-q', fileName]);
  if (ignored.ok) {
    return null;
  }

  const excludeInfo = await runGit(root, ['rev-parse', '--git-path', 'info/exclude']);
  if (!excludeInfo.ok || !excludeInfo.out) {
    return null;
  }

  const excludePath = isAbsolute(excludeInfo.out) ? excludeInfo.out : resolve(root, excludeInfo.out);
  const existing = await readFile(excludePath, 'utf8').catch(() => '');
  const lines = existing.split(/\r?\n/).map((line) => line.trim());
  if (lines.includes(fileName) || lines.includes(`/${fileName}`)) {
    return null;
  }

  await mkdir(dirname(excludePath), { recursive: true });
  const sepChar = existing.length > 0 && !existing.endsWith('\n') ? '\n' : '';
  await writeFile(excludePath, `${existing}${sepChar}${fileName}\n`, 'utf8');
  return null;
}

function addCloudNames(host: Record<string, string | undefined>, vars: readonly EnvVar[]): void {
  const names = new Set((host[NAMES_ENV] ?? '').split(',').filter(Boolean));
  for (const entry of vars) {
    host[entry.key] = entry.value;
    names.add(entry.key);
  }
  host[NAMES_ENV] = [...names].join(',');
}

async function saveCloudKeys(host: Record<string, string | undefined>, vars: readonly EnvVar[], saveCloud?: SaveKeysApi): Promise<SaveKeysResult> {
  if (!saveCloud) {
    return { saved: false, reason: 'Cloud key saving is not available.' };
  }

  try {
    await saveCloud([...vars]);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The keys could not be saved.';
    const safe = vars.reduce((out, entry) => (entry.value ? out.split(entry.value).join('[hidden]') : out), message);
    return { saved: false, reason: safe };
  }

  addCloudNames(host, vars);
  return { saved: true };
}

export async function saveKeys({ root, vars, host = process.env, saveCloud }: SaveKeysInput): Promise<SaveKeysResult> {
  const problem = validateVars(vars);
  if (problem) {
    return { saved: false, reason: problem };
  }

  if (host[HOST_ENV] === CLOUD_SANDBOX_HOST) {
    return saveCloudKeys(host, vars, saveCloud);
  }

  const fileName = (await existsLstat(join(root, ENV_LOCAL))) ? ENV_LOCAL : ENV_DEFAULT;
  const target = join(root, fileName);

  if (await existsLstat(target)) {
    const safe = await isInsideRoot(root, target);
    if (!safe) {
      return { saved: false, reason: `${fileName} is a symlink outside the project folder.` };
    }
  }

  const gitProblem = await ensureExcluded(root, fileName);
  if (gitProblem) {
    return { saved: false, reason: gitProblem };
  }

  const existing = await readFile(target, 'utf8').catch(() => '');
  let nextText: string;
  try {
    nextText = withEnv(existing, vars);
  } catch (error) {
    return { saved: false, reason: error instanceof Error ? error.message : 'Could not format keys.' };
  }

  const tempPath = `${target}.${randomBytes(6).toString('hex')}.tmp`;
  try {
    await writeFile(tempPath, nextText, { encoding: 'utf8', mode: FILE_MODE });
    await rename(tempPath, target);
  } catch {
    await unlink(tempPath).catch(() => undefined);
    return { saved: false, reason: `Could not write ${fileName}.` };
  }

  return { saved: true };
}
