import { randomBytes } from 'node:crypto';
import { posix } from 'node:path';
import { PREVIEW_BASE_PLACEHOLDER } from '$lib/cloud/preview-placeholder';

const DAY_MS = 24 * 60 * 60 * 1000;
export const PREVIEW_DAYS = [1, 7, 30];
const ID_BYTES = 9;
const META = 'meta.json';
const SITE = 'site';
const ID = /^[\w-]+$/;
const INDEX = 'index.html';
const PREVIEW_MAX_MB = 50;
export const PREVIEW_MAX_BYTES = PREVIEW_MAX_MB * 1024 * 1024;
const DROPPED = [/\.map$/, /(^|\/)\.env(\.|$)/];

export type Bucket = {
  put: (path: string, bytes: Uint8Array) => Promise<void>;
  get: (path: string) => Promise<Uint8Array | null>;
  remove: (paths: string[]) => Promise<void>;
  uploadUrl: (path: string) => Promise<string>;
  sizeOf: (path: string) => Promise<number | null>;
};

type Meta = { owner: string; repo: string; days: number; files: string[]; expiresAt: number | null };

export type PreviewAsk = { owner: string; repo: string; days: number; sizes: Record<string, number> };

export type PreviewUpload = { path: string; url: string };

const kept = (path: string) => !DROPPED.some((rule) => rule.test(path));

const total = (sizes: number[]) => sizes.reduce((sum, size) => sum + size, 0);

function inside(path: string): string | null {
  const normal = posix.normalize(path).replace(/^\/+/, '');

  return normal.startsWith('..') || !normal ? null : normal;
}

function checkSize(bytes: number) {
  if (bytes > PREVIEW_MAX_BYTES) {
    throw new Error(`a client preview holds at most ${PREVIEW_MAX_MB} MB`);
  }
}

export function previewStoreOf(bucket: Bucket) {
  const metaPath = (id: string) => `${id}/${META}`;
  const sitePath = (id: string, path: string) => `${id}/${SITE}/${path}`;
  const writeMeta = (id: string, record: Meta) => bucket.put(metaPath(id), new TextEncoder().encode(JSON.stringify(record)));

  async function record(id: string): Promise<Meta | null> {
    if (!ID.test(id)) {
      return null;
    }

    const bytes = await bucket.get(metaPath(id));
    return bytes ? JSON.parse(new TextDecoder().decode(bytes)) : null;
  }

  async function meta(id: string): Promise<Meta | null> {
    const found = await record(id);

    return found?.expiresAt ? found : null;
  }

  async function begin({ owner, repo, days, sizes }: PreviewAsk) {
    if (!PREVIEW_DAYS.includes(days)) {
      throw new Error(`a client preview lasts ${PREVIEW_DAYS.join(', ')} days`);
    }

    const stored = Object.entries(sizes).flatMap(([path, size]) => {
      const safe = inside(path);
      return safe && kept(safe) ? [[safe, Number(size) || 0] as const] : [];
    });
    if (!stored.some(([path]) => path === INDEX)) {
      throw new Error(`the build has no ${INDEX}`);
    }
    checkSize(total(stored.map(([, size]) => size)));

    const id = randomBytes(ID_BYTES).toString('base64url');
    const files = stored.map(([path]) => path);
    await writeMeta(id, { owner, repo, days, files, expiresAt: null });
    const uploads: PreviewUpload[] = await Promise.all(files.map(async (path) => ({ path, url: await bucket.uploadUrl(sitePath(id, path)) })));

    return { id, uploads };
  }

  async function finish(id: string, owner: string, now = Date.now()) {
    const pending = await record(id);
    if (pending?.owner !== owner || pending.expiresAt) {
      throw new Error('no preview upload to finish');
    }

    const sizes = await Promise.all(pending.files.map((path) => bucket.sizeOf(sitePath(id, path))));
    const missing = pending.files.find((_, index) => sizes[index] === null);
    if (missing) {
      throw new Error(`${missing} was not uploaded`);
    }

    try {
      checkSize(total(sizes as number[]));
    } catch (error) {
      await drop(id, pending);
      throw error;
    }

    const expiresAt = now + pending.days * DAY_MS;
    await writeMeta(id, { ...pending, expiresAt });
    return { id, expiresAt, repo: pending.repo };
  }

  const drop = (id: string, found: Meta) => bucket.remove([...found.files.map((path) => sitePath(id, path)), metaPath(id)]);

  async function file(id: string, path: string): Promise<Uint8Array | null> {
    const safe = inside(path);
    if (!safe || !(await meta(id))) {
      return null;
    }

    return bucket.get(sitePath(id, safe));
  }

  async function revoke(id: string, owner: string): Promise<boolean> {
    const found = await record(id);
    if (found?.owner !== owner) {
      return false;
    }

    await drop(id, found);
    return true;
  }

  return { begin, finish, file, meta, revoke };
}

export type PreviewStore = ReturnType<typeof previewStoreOf>;

const BUILT_BASE = PREVIEW_BASE_PLACEHOLDER.slice(1);
const ROOT_ATTR = new RegExp(`((?:src|href|action)=["'])\\/(?!\\/|${BUILT_BASE})`, 'g');
const ROOT_URL = new RegExp(`(url\\(\\s*["']?)\\/(?!\\/|${BUILT_BASE})`, 'g');

type Rule = (text: string, base: string) => string;

const rootPaths = (...rules: RegExp[]): Rule => (text, base) => rules.reduce((out, rule) => out.replace(rule, `$1${base}`), text);

const builtBase: Rule = (text, base) => text.replaceAll(PREVIEW_BASE_PLACEHOLDER, base.replace(/\/$/, ''));

const REBASED: Record<string, Rule[]> = {
  'text/html': [rootPaths(ROOT_ATTR, ROOT_URL), builtBase],
  'text/css': [rootPaths(ROOT_URL), builtBase],
  'text/javascript': [builtBase],
  'application/json': [builtBase]
};

export const REBASED_TYPES = new Set(Object.keys(REBASED));

export function rebased(text: string, type: string, base: string): string {
  return (REBASED[type] ?? []).reduce((out, rule) => rule(out, base), text);
}
