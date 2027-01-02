import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { wordsOf } from '@feega/plugin-api/permission-words';
import { MANIFEST_FILE, bundleOf, permissionsOf } from './bundle';
import { plainReason } from './failure';
import type { Fetcher } from './fetcher';
import { readRegistry, writeRegistry } from './registry';
import { SourceKind, sourceOf, type PluginSource } from './source';
import { unpack } from './unpack';

export type { Fetcher } from './fetcher';

const NPM_REGISTRY = 'https://registry.npmjs.org';
const NPM_HOST = 'registry.npmjs.org';
const GITHUB_CODELOAD = 'https://codeload.github.com';
const GITHUB_API = 'https://api.github.com';
const DEFAULT_BRANCH = 'HEAD';
const COMMIT_SHA = /^[0-9a-f]{40}$/;
const STAGING_PREFIX = '.incoming-';
const NPM_LATEST = 'latest';

export type Review = { id: string; name: string; version: string; words: string[] };

export type InstallDeps = { root: string; fetch: Fetcher; approve: (review: Review) => Promise<boolean> };

export type Outcome = { ok: true } | { ok: false; reason: string };

export type Installed = { ok: true; id: string; version: string } | { ok: false; reason: string };

function jsonOf<Shape>(bytes: Uint8Array): Shape | null {
  try {
    return JSON.parse(Buffer.from(bytes).toString('utf8')) as Shape;
  } catch {
    return null;
  }
}

async function npmTarball(source: Extract<PluginSource, { kind: SourceKind.Npm }>, fetch: Fetcher, text: string): Promise<string> {
  const path = source.name.replace('/', '%2F');
  const meta = jsonOf<{ dist?: { tarball?: string } }>(await fetch(`${NPM_REGISTRY}/${path}/${source.version ?? NPM_LATEST}`));
  if (!meta) {
    throw new Error(`npm did not return a package for ${text}.`);
  }
  const tarball = meta.dist?.tarball;
  if (!tarball || !URL.canParse(tarball) || new URL(tarball).hostname !== NPM_HOST) {
    throw new Error(`the tarball of ${source.name} is not on the npm registry`);
  }
  return tarball;
}

async function latestCommit(source: Extract<PluginSource, { kind: SourceKind.Github }>, fetch: Fetcher): Promise<string> {
  const found = jsonOf<{ sha?: string }>(await fetch(`${GITHUB_API}/repos/${source.owner}/${source.repo}/commits/${DEFAULT_BRANCH}`));
  if (!found?.sha || !COMMIT_SHA.test(found.sha)) {
    throw new Error(`Could not find the latest commit of ${source.owner}/${source.repo}.`);
  }
  return found.sha;
}

type Downloaded = { bytes: Uint8Array; commit?: string };

async function download(source: PluginSource, fetch: Fetcher, text: string): Promise<Downloaded> {
  if (source.kind === SourceKind.Npm) {
    return { bytes: await fetch(await npmTarball(source, fetch, text)) };
  }
  if (source.tag) {
    return { bytes: await fetch(`${GITHUB_CODELOAD}/${source.owner}/${source.repo}/tar.gz/refs/tags/${source.tag}`) };
  }
  const commit = await latestCommit(source, fetch);
  return { bytes: await fetch(`${GITHUB_CODELOAD}/${source.owner}/${source.repo}/tar.gz/${commit}`), commit };
}

function archiveFiles(bytes: Uint8Array, text: string): Map<string, Buffer> {
  try {
    return unpack(bytes);
  } catch {
    throw new Error(`The download from ${text} is not a plugin archive.`);
  }
}

async function stage(versions: string, files: Map<string, Buffer>): Promise<string> {
  await mkdir(versions, { recursive: true });
  const staging = await mkdtemp(join(versions, STAGING_PREFIX));
  try {
    for (const [path, bytes] of files) {
      const target = join(staging, path);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, bytes);
    }
  } catch (error) {
    await rm(staging, { recursive: true, force: true });
    throw error;
  }
  return staging;
}

async function place(versions: string, version: string, files: Map<string, Buffer>) {
  const staging = await stage(versions, files);
  const target = join(versions, version);
  await rm(target, { recursive: true, force: true });
  await rename(staging, target);
}

async function dropOthers(versions: string, keep: string) {
  for (const name of await readdir(versions)) {
    if (name !== keep) {
      await rm(join(versions, name), { recursive: true, force: true });
    }
  }
}

async function install({ root, fetch, approve }: InstallDeps, text: string): Promise<Installed> {
  const source = sourceOf(text);
  if (!source) {
    return { ok: false, reason: `${text} is not a source: use github:owner/repo[@tag] or an npm package name[@version]` };
  }
  const { bytes, commit } = await download(source, fetch, text);
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const files = archiveFiles(bytes, text);
  const read = bundleOf(files.get(MANIFEST_FILE)?.toString('utf8'));
  if (!read.ok) {
    return read;
  }
  const { manifest, main } = read.bundle;
  if (!files.has(main)) {
    return { ok: false, reason: `the archive has no ${main}` };
  }

  const registry = readRegistry(root);
  const held = registry.installed[manifest.id];
  const same = held?.version === manifest.version;
  if (same && held.sha256 !== sha256) {
    return { ok: false, reason: `${manifest.id}@${manifest.version} changed since it was installed: publish a new version instead` };
  }
  if (!same && !(await approve({ id: manifest.id, name: manifest.name, version: manifest.version, words: wordsOf(manifest) }))) {
    return { ok: false, reason: 'not approved' };
  }

  const versions = join(root, manifest.id);
  await place(versions, manifest.version, files);
  const entry = { version: manifest.version, source: text, sha256, permissions: permissionsOf(manifest), ...(commit ? { commit } : {}) };
  writeRegistry(root, { ...registry, installed: { ...registry.installed, [manifest.id]: entry } });
  await dropOthers(versions, manifest.version);
  return { ok: true, id: manifest.id, version: manifest.version };
}

export async function installPlugin(deps: InstallDeps, text: string): Promise<Installed> {
  try {
    return await install(deps, text);
  } catch (error) {
    return { ok: false, reason: plainReason(error, text) };
  }
}

export async function removePlugin(root: string, id: string): Promise<Outcome> {
  const registry = readRegistry(root);
  if (!registry.installed[id]) {
    return { ok: false, reason: `${id} is not installed` };
  }
  const { [id]: _gone, ...installed } = registry.installed;
  writeRegistry(root, { ...registry, installed, disabled: registry.disabled.filter((one) => one !== id) });
  await rm(join(root, id), { recursive: true, force: true });
  return { ok: true };
}
