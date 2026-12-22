import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Script } from 'node:vm';
import { parseManifest, type Manifest } from '@feega/plugin-api/manifest';
import { wordsOf } from '@feega/plugin-api/permission-words';
import { SDK_SCRIPT } from '@feega/plugin-api/sdk-script';
import { MANIFEST_FILE, bundleOf, permissionsOf } from './bundle';

export const PROJECT_PLUGINS_DIR = join('.feega', 'plugins');

const MAIN_FILE = 'plugin.js';
const VERSIONS_DIR = '.versions';
const NAME = /^[a-z0-9][a-z0-9-]{0,39}$/;
const MAX_SCRIPT_BYTES = 200_000;
const SCRIPT_MARK = '//# feega-script';
const SCRIPT_END = '\n});\n';
const INDENT = 2;

export type Failure = { ok: false; reason: string };

export type Saved = { ok: true; name: string; id: string; version: number; hash: string; words: string[]; permissions: string[] } | Failure;

export type Version = { n: number; hash: string; current: boolean };

export type Checked = { ok: true; id: string; name: string; version: string; hash: string; words: string[]; permissions: string[]; contributions: string[] } | { ok: false; problems: string[] };

export type Folder = { manifest: Manifest; code: string; hash: string };

export type Read = ({ ok: true } & Folder) | Failure;

export const projectPluginsDir = (project: string) => join(project, PROJECT_PLUGINS_DIR);

const dirOf = (project: string, name: string) => join(projectPluginsDir(project), name);

export const projectPluginId = (name: string) => `project.${name}`;

export const hashOf = (manifestText: string, code: string) => createHash('sha256').update(manifestText).update('\0').update(code).digest('hex');

export const wrapScript = (script: string) => `${SDK_SCRIPT}\nFeegaSdk.runPlugin((api) => {\n${SCRIPT_MARK}\n${script}${SCRIPT_END}`;

export const scriptOf = (code: string): string | null => {
  const after = code.split(`${SCRIPT_MARK}\n`)[1];
  return after !== undefined && after.endsWith(SCRIPT_END) ? after.slice(0, -SCRIPT_END.length) : null;
};

const text = (path: string) => readFile(path, 'utf8').then((content) => content, () => undefined);

async function versionNumbers(dir: string): Promise<number[]> {
  const names = await readdir(join(dir, VERSIONS_DIR)).catch(() => [] as string[]);
  return names.map(Number).filter(Number.isInteger).sort((a, b) => a - b);
}

export async function readFolder(dir: string): Promise<Read> {
  const manifestText = await text(join(dir, MANIFEST_FILE));
  const read = bundleOf(manifestText);
  if (!read.ok) {
    return read;
  }
  const code = await text(join(dir, read.bundle.main));
  return code === undefined ? { ok: false, reason: `there is no ${read.bundle.main}` } : { ok: true, manifest: read.bundle.manifest, code, hash: hashOf(manifestText!, code) };
}

function syntaxProblem(code: string): string | null {
  try {
    new Script(code);
    return null;
  } catch (error) {
    return `the script does not parse: ${(error as Error).message}`;
  }
}

async function commit(project: string, name: string, manifest: Record<string, unknown>, code: string): Promise<Saved> {
  const dir = dirOf(project, name);
  const n = ((await versionNumbers(dir)).at(-1) ?? 0) + 1;
  const stamped: Record<string, unknown> = { ...manifest, id: projectPluginId(name), version: `1.0.${n}` };
  delete stamped.main;
  const parsed = parseManifest(stamped);
  if (!parsed.ok) {
    return parsed;
  }
  const manifestText = `${JSON.stringify(stamped, null, INDENT)}\n`;
  const held = join(dir, VERSIONS_DIR, String(n));
  await mkdir(held, { recursive: true });
  await writeFile(join(held, MANIFEST_FILE), manifestText);
  await writeFile(join(held, MAIN_FILE), code);
  await cp(join(held, MAIN_FILE), join(dir, MAIN_FILE));
  await cp(join(held, MANIFEST_FILE), join(dir, MANIFEST_FILE));
  return { ok: true, name, id: projectPluginId(name), version: n, hash: hashOf(manifestText, code), words: wordsOf(parsed.manifest), permissions: permissionsOf(parsed.manifest) };
}

export async function saveProjectPlugin(project: string, input: { name: string; manifest: Record<string, unknown>; script: string }): Promise<Saved> {
  if (!NAME.test(input.name)) {
    return { ok: false, reason: 'name must be lowercase letters, digits and dashes, at most 40 characters' };
  }
  if (input.script.trim() === '' || Buffer.byteLength(input.script) > MAX_SCRIPT_BYTES) {
    return { ok: false, reason: `the script must hold code and stay under ${MAX_SCRIPT_BYTES} bytes` };
  }
  const code = wrapScript(input.script);
  const broken = syntaxProblem(code);
  return broken ? { ok: false, reason: broken } : commit(project, input.name, input.manifest, code);
}

export async function projectPluginNames(project: string): Promise<string[]> {
  const entries = await readdir(projectPluginsDir(project), { withFileTypes: true }).catch(() => []);
  return entries.filter((entry) => entry.isDirectory() && NAME.test(entry.name)).map((entry) => entry.name);
}

export async function readProjectPlugin(project: string, name: string): Promise<({ ok: true; manifest: Manifest; script: string | null; version: number; hash: string }) | Failure> {
  const read = await readFolder(dirOf(project, name));
  if (!read.ok) {
    return read;
  }
  return { ok: true, manifest: read.manifest, script: scriptOf(read.code), version: Number(read.manifest.version.split('.')[2]), hash: read.hash };
}

export async function projectVersions(project: string, name: string): Promise<Version[]> {
  const dir = dirOf(project, name);
  const live = await readFolder(dir);
  const out: Version[] = [];
  for (const n of await versionNumbers(dir)) {
    const held = await readFolder(join(dir, VERSIONS_DIR, String(n)));
    if (held.ok) {
      out.push({ n, hash: held.hash, current: live.ok && live.hash === held.hash });
    }
  }
  return out;
}

export async function revertProjectPlugin(project: string, name: string, to: number): Promise<Saved> {
  const held = join(dirOf(project, name), VERSIONS_DIR, String(to));
  const manifestText = await text(join(held, MANIFEST_FILE));
  const code = await text(join(held, MAIN_FILE));
  if (manifestText === undefined || code === undefined) {
    return { ok: false, reason: `${name} has no version ${to}` };
  }
  return commit(project, name, JSON.parse(manifestText), code);
}

export async function removeProjectPlugin(project: string, name: string): Promise<void> {
  await rm(dirOf(project, name), { recursive: true, force: true });
}

export async function checkProjectPlugin(project: string, name: string): Promise<Checked> {
  const read = await readFolder(dirOf(project, name));
  if (!read.ok) {
    return { ok: false, problems: [read.reason] };
  }
  const problems = [syntaxProblem(read.code)].filter((problem): problem is string => problem !== null);
  if (read.manifest.id !== projectPluginId(name)) {
    problems.push(`the id must be ${projectPluginId(name)}`);
  }
  const places = Object.entries(read.manifest.contributions).flatMap(([point, entries]) => (entries ?? []).map((entry) => `${point}/${entry.id}`));
  if (places.length === 0) {
    problems.push('the manifest contributes nothing: the tool would never show');
  }
  if (problems.length) {
    return { ok: false, problems };
  }
  return { ok: true, id: read.manifest.id, name: read.manifest.name, version: read.manifest.version, hash: read.hash, words: wordsOf(read.manifest), permissions: permissionsOf(read.manifest), contributions: places };
}
