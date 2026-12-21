import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { IMAGE_EXTENSIONS, IMAGE_MIME, PublicDir, extensionOfImage, imageRefusal, publicDirOf as publicDirFor } from './image-rules';

export { IMAGE_EXTENSIONS };

const IMAGES_DIR = 'images';
const EXISTS = 'EEXIST';
const FALLBACK_STEM = 'image';
const MISSING_IMAGE = 'This image is not in the project';

export type Copied = { ok: true; url: string } | { ok: false; reason: string };

const exists = (path: string) => stat(path).then(() => true, () => false);

async function publicDirOf(appRoot: string): Promise<PublicDir> {
  const text = await readFile(join(appRoot, 'package.json'), 'utf8').catch(() => '{}');
  const manifest = JSON.parse(text) as Record<string, Record<string, string> | undefined>;
  const names = Object.keys({ ...manifest.dependencies, ...manifest.devDependencies });
  const folders = (await Promise.all(Object.values(PublicDir).map(async (dir) => ((await exists(join(appRoot, dir))) ? dir : null)))).filter((dir) => dir !== null);

  return publicDirFor(names, folders);
}

function stemOf(file: string): string {
  const stem = basename(file, extname(file)).replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
  return stem || FALLBACK_STEM;
}

async function written(dir: string, stem: string, extension: string, bytes: Uint8Array): Promise<string> {
  for (let n = 1; ; n++) {
    const name = `${stem}${n === 1 ? '' : `-${n}`}${extension}`;
    try {
      await writeFile(join(dir, name), bytes, { flag: 'wx' });
      return name;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== EXISTS) {
        throw error;
      }
    }
  }
}

export async function imagesDirOf(root: string, appDir: string): Promise<string> {
  return join(appDir, await publicDirOf(join(root, appDir)), IMAGES_DIR);
}

export async function copyImage(appRoot: string, fileName: string, bytes: Uint8Array): Promise<Copied> {
  const extension = extname(fileName).toLowerCase();
  const refusal = imageRefusal(fileName, bytes.length);
  if (refusal) {
    return { ok: false, reason: refusal };
  }
  const dir = join(appRoot, await publicDirOf(appRoot), IMAGES_DIR);
  await mkdir(dir, { recursive: true });
  const name = await written(dir, stemOf(fileName), extension, bytes);
  return { ok: true, url: `/${IMAGES_DIR}/${name}` };
}

export const IMAGE_LIST_CAP = 200;
const LIST_DEPTH = 4;

async function imagesUnder(folder: string, prefix: string, depth: number): Promise<string[]> {
  const entries = await readdir(join(folder, prefix), { withFileTypes: true }).catch(() => []);
  const urls: string[] = [];

  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const path = `${prefix}/${entry.name}`;
    if (entry.isDirectory() && depth < LIST_DEPTH) {
      urls.push(...(await imagesUnder(folder, path, depth + 1)));
      continue;
    }
    if (entry.isFile() && IMAGE_EXTENSIONS.includes(extensionOfImage(entry.name))) {
      urls.push(path);
    }
  }

  return urls;
}

export async function listImages(appRoot: string): Promise<string[]> {
  const folder = join(appRoot, await publicDirOf(appRoot));

  return (await imagesUnder(folder, '', 0)).sort().slice(0, IMAGE_LIST_CAP);
}

export const PREVIEW_CAP = 24;

export async function previewsOf(appRoot: string, urls: string[]): Promise<Record<string, string>> {
  const shown = await Promise.all(urls.slice(0, PREVIEW_CAP).map(async (url) => [url, await previewImage(appRoot, url)] as const));

  return Object.fromEntries(shown.flatMap(([url, out]) => (out.ok ? [[url, out.url]] : [])));
}

const outside = (src: string): boolean => src.split('/').includes('..') || !src.startsWith('/');

export async function previewImage(appRoot: string, src: string): Promise<Copied> {
  if (outside(src)) {
    return { ok: false, reason: MISSING_IMAGE };
  }
  const first = await publicDirOf(appRoot);
  const folders = [first, ...Object.values(PublicDir).filter((dir) => dir !== first)];

  for (const folder of folders) {
    const bytes = await readFile(join(appRoot, folder, src)).catch(() => null);
    const refusal = bytes ? imageRefusal(src, bytes.length) : MISSING_IMAGE;
    if (bytes && !refusal) {
      return { ok: true, url: `data:${IMAGE_MIME[extensionOfImage(src)]};base64,${bytes.toString('base64')}` };
    }
  }

  return { ok: false, reason: MISSING_IMAGE };
}
